import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { LicenseEngine, type LicensePlan, type PublicSessionUser } from './server/licenseEngine.ts';
import { buildDesktopSourceZip } from './server/desktopPackageBuilder.ts';
import {
  buildSapekasCrosshairExe,
  buildSapekasOptimizerExe,
  validateExecutablePanelUrl,
} from './server/windowsExeGenerator.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction =
  process.env.NODE_ENV === 'production' ||
  Boolean(process.env.RENDER) ||
  Boolean(process.env.RAILWAY_ENVIRONMENT);

// Confined server-side data & database paths (configurable via env for Node.js hosting)
const dataDir = process.env.SAPEKAS_DATA_DIR
  ? path.resolve(process.env.SAPEKAS_DATA_DIR)
  : path.resolve(process.cwd(), '.data');
const dbPath = process.env.SAPEKAS_DB_PATH
  ? path.resolve(process.env.SAPEKAS_DB_PATH)
  : path.resolve(dataDir, 'sapekas.db');
const legacyJsonPath = path.resolve(dataDir, 'sapekas-auth.json');

const engine = new LicenseEngine({
  dbPath,
  legacyJsonPath,
  sessionSecret: process.env.SESSION_SECRET,
  keySecret: process.env.SAPEKAS_KEY_SECRET,
  adminEnvKey: process.env.SAPEKAS_ADMIN_KEY,
});

// Sliding-window rate limiter + failed-auth brute-force protection (per IP)
const rateBuckets = new Map<string, number[]>();
const failedAuthBuckets = new Map<string, { fails: number[]; blockedUntil: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;
const FAIL_WINDOW_MS = 5 * 60_000;
const FAIL_MAX_ATTEMPTS = 10;
const FAIL_BLOCK_MS = 5 * 60_000;

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'local';
}

function authRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = getClientIp(req);
  const now = Date.now();

  const failRec = failedAuthBuckets.get(ip);
  if (failRec && failRec.blockedUntil > now) {
    res.status(429).json({
      error: 'Muitas tentativas inválidas seguidas. Aguarde alguns minutos antes de tentar novamente.',
    });
    return;
  }

  const prev = rateBuckets.get(ip) ?? [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Muitas tentativas em sequência. Aguarde um minuto e tente novamente.',
    });
    return;
  }
  recent.push(now);
  rateBuckets.set(ip, recent);
  next();
}

function recordAuthFailure(ip: string): void {
  const now = Date.now();
  const rec = failedAuthBuckets.get(ip) ?? { fails: [], blockedUntil: 0 };
  rec.fails = rec.fails.filter((ts) => now - ts < FAIL_WINDOW_MS);
  rec.fails.push(now);
  if (rec.fails.length >= FAIL_MAX_ATTEMPTS) {
    rec.blockedUntil = now + FAIL_BLOCK_MS;
    rec.fails = [];
  }
  failedAuthBuckets.set(ip, rec);
}

function clearAuthFailures(ip: string): void {
  failedAuthBuckets.delete(ip);
}

interface AuthenticatedRequest extends Request {
  authUser?: PublicSessionUser;
  authJti?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }
  const verified = engine.verifyBearerToken(token);
  if (!verified.ok) {
    res.status(401).json({ error: verified.error });
    return;
  }
  req.authUser = verified.user;
  req.authJti = verified.jti;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Acesso restrito ao administrador do painel.' });
    return;
  }
  next();
}

const VALID_PLANS: readonly LicensePlan[] = ['semanal', 'mensal', 'trimestral', 'lifetime'];

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');

    const forwardedProto = req.headers['x-forwarded-proto'];
    const isHttps =
      req.secure ||
      (typeof forwardedProto === 'string' && forwardedProto.split(',')[0].trim() === 'https');
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const scriptSrc = isProduction
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "img-src 'self' data: blob:",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        scriptSrc,
        "connect-src 'self' ws: wss:",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com",
        "base-uri 'self'",
        "object-src 'none'",
      ].join('; ')
    );
    next();
  });

  app.use(express.json({ limit: '64kb' }));
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError) {
      res.status(400).json({ error: 'Payload JSON inválido.' });
      return;
    }
    next(err);
  });

  // Healthcheck for Node.js hosting & desktop app connectivity probe
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      backendOnline: true,
      database: engine.getStorageMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // Public auth status (only booleans, never leaks secrets or usernames)
  app.get('/api/auth/status', (_req, res) => {
    res.json({
      ...engine.getAuthStatus(),
      backendOnline: true,
    });
  });

  // One-time First-Run Admin Setup (locks itself once claimed or when SAPEKAS_ADMIN_KEY is set)
  app.post('/api/auth/bootstrap-admin', authRateLimit, (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = engine.bootstrapAdmin({
      username: typeof body.username === 'string' ? body.username : '',
      password: typeof body.password === 'string' ? body.password : '',
      hwid: typeof body.hwid === 'string' ? body.hwid : undefined,
    });
    if (!result.ok) {
      recordAuthFailure(ip);
      res.status(result.status).json({ error: result.error });
      return;
    }
    clearAuthFailures(ip);
    res.status(201).json({ token: result.token, user: result.user });
  });

  // Env-key Admin Claim (enabled only when SAPEKAS_ADMIN_KEY is configured in environment)
  app.post('/api/auth/admin-key-claim', authRateLimit, (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = engine.claimAdminWithEnvKey({
      adminKey: typeof body.adminKey === 'string' ? body.adminKey : '',
      username: typeof body.username === 'string' ? body.username : '',
      password: typeof body.password === 'string' ? body.password : '',
      hwid: typeof body.hwid === 'string' ? body.hwid : undefined,
    });
    if (!result.ok) {
      recordAuthFailure(ip);
      res.status(result.status).json({ error: result.error });
      return;
    }
    clearAuthFailures(ip);
    res.json({ token: result.token, user: result.user });
  });

  // Browser panel is Admin-only; client License Key access happens inside SapekasOptimizer.exe
  app.post('/api/auth/activate', authRateLimit, (_req, res) => {
    res.status(403).json({
      error: 'O painel no navegador é exclusivo do administrador. Clientes devem abrir o SapekasOptimizer.exe.',
    });
  });

  // Admin sign-in on browser panel (rejects non-admin accounts)
  app.post('/api/auth/login', authRateLimit, (req, res) => {
    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = engine.loginWithPassword({
      username: typeof body.username === 'string' ? body.username : '',
      password: typeof body.password === 'string' ? body.password : '',
      hwid: typeof body.hwid === 'string' ? body.hwid : 'HWID-ADMIN',
    });
    if (!result.ok) {
      recordAuthFailure(ip);
      res.status(result.status).json({ error: result.error });
      return;
    }
    if (result.user.role !== 'admin') {
      const check = engine.verifyBearerToken(result.token);
      if (check.ok) {
        engine.revokeToken(check.jti);
      }
      recordAuthFailure(ip);
      res.status(403).json({
        error: 'O painel no navegador é exclusivo do administrador. Clientes devem usar o SapekasOptimizer.exe.',
      });
      return;
    }
    clearAuthFailures(ip);
    res.json({ token: result.token, user: result.user });
  });

  // Desktop App online License Key login (blocked for regular browser clients)
  app.post('/api/auth/key-login', authRateLimit, (req, res) => {
    const clientTag = String(req.headers['x-sapekas-client'] || '').trim().toLowerCase();
    if (clientTag !== 'desktop-webview2') {
      res.status(403).json({
        error: 'O painel no navegador é exclusivo do administrador. Clientes devem abrir o SapekasOptimizer.exe.',
      });
      return;
    }

    const ip = getClientIp(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const result = engine.authenticateWithKeyOnly({
      keyCode: typeof body.keyCode === 'string' ? body.keyCode : '',
      hwid: typeof body.hwid === 'string' ? body.hwid : 'HWID-DESKTOP',
    });
    if (!result.ok) {
      recordAuthFailure(ip);
      res.status(result.status).json({ error: result.error });
      return;
    }
    clearAuthFailures(ip);
    res.json({ token: result.token, user: result.user });
  });

  // Verify active Bearer session
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Server-side logout revoking the active Bearer token
  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authJti) {
      engine.revokeToken(req.authJti);
    }
    res.json({ ok: true });
  });

  // Admin-only License Key management endpoints
  app.get('/api/keys', requireAuth, requireAdmin, (_req, res) => {
    res.json({ keys: engine.listKeys() });
  });

  app.post('/api/keys/generate', requireAuth, requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawPlan = typeof body.plan === 'string' ? body.plan : '';
    if (!VALID_PLANS.includes(rawPlan as LicensePlan)) {
      res.status(400).json({ error: 'Plano de licença inválido.' });
      return;
    }
    const rawQty =
      body.quantity === undefined
        ? 1
        : typeof body.quantity === 'number'
        ? body.quantity
        : Number(body.quantity);
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 25) {
      res.status(400).json({ error: 'Quantidade deve ser um número inteiro entre 1 e 25.' });
      return;
    }
    const note = typeof body.note === 'string' ? body.note.slice(0, 120) : '';
    const createdKeys = engine.generateKeys({
      plan: rawPlan as LicensePlan,
      quantity: rawQty,
      note,
    });
    res.status(201).json({ createdKeys, keys: engine.listKeys() });
  });

  app.post('/api/keys/revoke', requireAuth, requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code : '';
    const result = engine.toggleKeyRevocation(code);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ key: result.key, keys: engine.listKeys() });
  });

  app.post('/api/keys/reset-hwid', requireAuth, requireAdmin, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const code = typeof body.code === 'string' ? body.code : '';
    const result = engine.resetKeyHwid(code);
    if (!result.ok) {
      res.status(404).json({ error: result.error });
      return;
    }
    res.json({ key: result.key, keys: engine.listKeys() });
  });

  // In-memory state mirror when /api/native/crosshair is called outside the WebView2 desktop host
  let lastNativeCrosshairState: Record<string, unknown> = { enabled: false };

  app.get('/api/native/crosshair', requireAuth, requireAdmin, (_req, res) => {
    res.json({ ok: true, mode: 'server-mirror', state: lastNativeCrosshairState });
  });

  app.post('/api/native/crosshair', requireAuth, requireAdmin, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    lastNativeCrosshairState = { ...body, enabled: Boolean(body.enabled) };
    res.json({ ok: true, mode: 'server-mirror', state: lastNativeCrosshairState });
  });

  app.post('/api/native/crosshair/close', requireAuth, requireAdmin, (_req, res) => {
    lastNativeCrosshairState = { ...lastNativeCrosshairState, enabled: false };
    res.json({ ok: true, mode: 'server-mirror' });
  });

  // Complete Windows WebView2 + Native TopMost Crosshair Desktop Source & 1-Click Builder (.zip)
  app.get('/api/download/sapekas-desktop.zip', requireAuth, requireAdmin, (req, res) => {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol;
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    const envPublicUrl =
      (process.env.RENDER_EXTERNAL_URL ? String(process.env.RENDER_EXTERNAL_URL).trim() : '') ||
      (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${String(process.env.RAILWAY_PUBLIC_DOMAIN).trim()}` : '') ||
      (process.env.APP_URL && !String(process.env.APP_URL).includes('ais-dev-')
        ? String(process.env.APP_URL).trim()
        : '');
    const fallbackUrl = envPublicUrl || `${proto}://${Array.isArray(host) ? host[0] : host}`;
    const requestedUrl = typeof req.query.url === 'string' && req.query.url.trim() ? req.query.url : fallbackUrl;
    const safeUrl = validateExecutablePanelUrl(requestedUrl, validateExecutablePanelUrl(fallbackUrl));
    const zipBuffer = buildDesktopSourceZip(safeUrl);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="SapekasOptimizer-Desktop.zip"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(zipBuffer);
  });

  // Native 64-bit Windows PE32+ executable download (Admin-only, embeds backend URL ONLY — zero secrets)
  app.get('/api/download/sapekas-optimizer.exe', requireAuth, requireAdmin, (req, res) => {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol;
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    const envPublicUrl =
      (process.env.RENDER_EXTERNAL_URL ? String(process.env.RENDER_EXTERNAL_URL).trim() : '') ||
      (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${String(process.env.RAILWAY_PUBLIC_DOMAIN).trim()}` : '') ||
      (process.env.APP_URL && !String(process.env.APP_URL).includes('ais-dev-')
        ? String(process.env.APP_URL).trim()
        : '');
    const fallbackUrl = envPublicUrl || `${proto}://${Array.isArray(host) ? host[0] : host}`;
    const requestedUrl = typeof req.query.url === 'string' && req.query.url.trim() ? req.query.url : fallbackUrl;
    const safeUrl = validateExecutablePanelUrl(requestedUrl, validateExecutablePanelUrl(fallbackUrl));
    const exeBuffer = buildSapekasOptimizerExe(safeUrl);
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader('Content-Disposition', 'attachment; filename="SapekasOptimizer.exe"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(exeBuffer);
  });

  app.post('/api/download/mira-fixa.exe', requireAuth, requireAdmin, (req, res) => {
    const rawConfig = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const exeBuffer = buildSapekasCrosshairExe(rawConfig);
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader('Content-Disposition', 'attachment; filename="SapekasMiraFixa.exe"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(exeBuffer);
  });

  app.get('/api/download/mira-fixa.exe', requireAuth, requireAdmin, (req, res) => {
    const q = req.query;
    const exeBuffer = buildSapekasCrosshairExe({
      style: typeof q.style === 'string' ? (q.style as never) : undefined,
      color: typeof q.color === 'string' ? q.color : undefined,
      size: typeof q.size === 'string' ? Number(q.size) : undefined,
      thickness: typeof q.thickness === 'string' ? Number(q.thickness) : undefined,
      gap: typeof q.gap === 'string' ? Number(q.gap) : undefined,
      opacity: typeof q.opacity === 'string' ? Number(q.opacity) : undefined,
      outline: typeof q.outline === 'string' ? q.outline !== 'false' : undefined,
      outlineWidth: typeof q.outlineWidth === 'string' ? Number(q.outlineWidth) : undefined,
      centerDot: typeof q.centerDot === 'string' ? q.centerDot === 'true' : undefined,
      dotSize: typeof q.dotSize === 'string' ? Number(q.dotSize) : undefined,
      offsetX: typeof q.offsetX === 'string' ? Number(q.offsetX) : undefined,
      offsetY: typeof q.offsetY === 'string' ? Number(q.offsetY) : undefined,
    });
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
    res.setHeader('Content-Disposition', 'attachment; filename="SapekasMiraFixa.exe"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.send(exeBuffer);
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sapekas Optimizer server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sapekas server:', err);
  process.exit(1);
});
