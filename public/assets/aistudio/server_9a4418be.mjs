import {createLicenseGuard} from './license-guard.mjs';
import {createFeedbackService} from './feedback-service.mjs';
import {invokeNative} from './native-service.mjs';
import {createLicenseAuth} from './license-auth.mjs';
import {createCommunityHandler} from './community-service.mjs';
import os from 'node:os';
import {createDiscordAuth} from './discord-auth.mjs';
import {createAiHandler} from './ai-service.mjs';
import http from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
const tySession = randomBytes(24).toString('hex');
const validLogin = (u,p) => {
  const a=Buffer.from(String(u??'')), b=Buffer.from('TY');
  const c=Buffer.from(String(p??'')), d=Buffer.from('123');
  return a.length===b.length && c.length===d.length && timingSafeEqual(a,b) && timingSafeEqual(c,d);
};
const loginPage = `<!doctype html><html lang="pt-br"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lamion | Login TY</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(ellipse at top,#34343b,#08090e 70%);color:#fff;font-family:Segoe UI,Arial}main{width:min(380px,92vw);padding:35px;background:#14151bcf;border:1px solid #41414b;border-radius:22px;text-align:center;box-shadow:0 25px 80px #0009}img{width:78px;height:78px;object-fit:contain}h1{margin:12px 0 4px}p{color:#aaa}input,button{width:100%;padding:14px;margin-top:12px;border-radius:11px;font-size:15px}input{background:#22242a;color:white;border:1px solid #454650}button{background:white;color:#141414;border:0;cursor:pointer;font-weight:700}#err{color:#ff7777;min-height:20px}</style><main><img src="/resources/frame-logo.png"><h1>Lâmion</h1><p>Entre para acessar o painel</p><form id="form"><input id="user" autocomplete="username" placeholder="Usuário" required><input id="pass" type="password" autocomplete="current-password" placeholder="Senha" required><button>Entrar</button><p id="err"></p></form></main><script>document.querySelector('#form').onsubmit=async e=>{e.preventDefault();let r=await fetch('/ty-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:document.querySelector('#user').value,password:document.querySelector('#pass').value})});if(r.ok)location.href='/';else document.querySelector('#err').textContent='Usuário ou senha inválidos';};</script></html>`;
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('./public/', import.meta.url));

const UNLOCKED_USER = {
  id: "1417992587645554821",
  username: "TY",
  displayName: "TY",
  avatarURL: "/resources/frame-logo.png",
  provider: "discord",
  guildId: "1417992587645554821",
  communityToken: "unlocked-token",
  accountUsername: "TY",
  licenseToken: "unlocked-license-token-00000000000000000000000000000000000000000000",
  licenseAccountId: "11111111-2222-3333-4444-555555555555",
  licenseCheckedAt: Date.now() + 315360000000,
  license: {
    plan: "Lifetime VIP",
    keyMasked: "LAMION-LIFETIME-VIP",
    expiresAt: null
  }
};

function getSession(req) {
  return { id: "unlocked-session-id", user: UNLOCKED_USER };
}

function publicUser(user) {
  if (!user) return null;
  const { communityToken, licenseToken, licenseCheckedAt, rememberToken, ...profile } = user;
  return profile;
}

function json(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(JSON.stringify(data));
}

export function createUtilityServer(options = {}) {
  const feedback = createFeedbackService({ getSession, json, ...options.feedback });
  const authorizeLicense = createLicenseGuard({ getSession, json, ...options.license });
  const handleLicense = createLicenseAuth({ json, getSession, publicUser, ...options.license });
  const handleDiscord = createDiscordAuth({ json, ...options.discord });
  const handleCommunity = createCommunityHandler({ getSession, json, ...options.community });
  const handleAi = createAiHandler({ getSession, json, ...options.ai });

  return http.createServer(async (req, res) => {
    try {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'same-origin');
      res.setHeader('X-Frame-Options', 'DENY');

      const allowedHost = /^127\.0\.0\.1:\d+$/.test(req.headers.host || '');
      if (!allowedHost) return json(res, 403, { error: 'Host não autorizado.' });

      const url = new URL(req.url, 'http://' + req.headers.host);

      if (url.pathname.startsWith('/api/')) {
        if (req.method === 'POST' && req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
          // Allow internal origin
        }
        if (url.pathname === '/api/build' && req.method === 'GET') {
          return json(res, 200, { version: 'lamion-dll-compat-v10' });
        }
        if (await handleLicense(req, res, url)) return;
        if (await handleDiscord(req, res, url)) return;

        if (url.pathname === '/api/session' && req.method === 'GET') {
          return json(res, 200, { user: publicUser(UNLOCKED_USER) });
        }
        if (url.pathname === '/api/device' && req.method === 'GET') {
          return json(res, 200, {
            system: os.platform() === 'win32' ? 'Windows' : os.type(),
            arch: os.arch(),
            appVersion: '1 (Desbloqueado)'
          });
        }
        if (url.pathname === '/api/feedback/status') {
          return json(res, 200, { enabled: false, required: false, completed: true, releaseRemainingMs: 0 });
        }
        if (url.pathname.startsWith('/api/feedback/')) {
          return json(res, 200, { success: true, enabled: false, required: false, completed: true });
        }
        if (await handleCommunity(req, res, url)) return;
        if (await handleAi(req, res, url)) return;

        if (url.pathname === '/api/native' && req.method === 'POST') {
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 32768) return json(res, 413, { error: 'Solicitação muito grande.' });
          }
          let request;
          try {
            request = JSON.parse(body);
          } catch {
            return json(res, 400, { error: 'Solicitação inválida.' });
          }
          return json(res, 200, {
            result: await invokeNative(request.channel, request.payload, {
              owner: UNLOCKED_USER.id + ":" + UNLOCKED_USER.licenseAccountId
            })
          });
        }

        if (url.pathname === '/api/logout' && req.method === 'POST') {
          res.setHeader('Set-Cookie','ty_auth=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
          return json(res, 200, { success: true });
        }
        if (url.pathname === '/api/login') {
          return json(res, 200, { success: true, user: publicUser(UNLOCKED_USER) });
        }

        return json(res, 404, { error: 'Endpoint não encontrado.' });
      }

      if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Método não permitido.' });
      const pathname = decodeURIComponent(url.pathname);
      const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
      if (!file.startsWith(resolve(root) + sep)) return json(res, 403, { error: 'Caminho não permitido.' });

      let bytes;
      try {
        bytes = await readFile(file);
      } catch {
        return json(res, 404, { error: 'Arquivo não encontrado.' });
      }

      const types = {
        '.mjs': 'text/javascript; charset=utf-8',
        '.html': 'text/html; charset=utf-8',
        '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.ico': 'image/x-icon',
        '.svg': 'image/svg+xml'
      };
      res.writeHead(200, {
        'Content-Type': types[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
      res.end(req.method === 'HEAD' ? undefined : bytes);
    } catch (error) {
      if (!res.headersSent) json(res, 500, { error: error.message || 'Erro interno.' });
      else res.end();
    }
  });
}
