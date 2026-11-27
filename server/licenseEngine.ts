import crypto from 'node:crypto';
import { SapekasAuthDatabase } from './database.ts';

export type LicensePlan = 'semanal' | 'mensal' | 'trimestral' | 'lifetime';
export type LicenseKeyStatus = 'available' | 'active' | 'revoked' | 'expired';
export type AccountRole = 'admin' | 'member';

export interface StoredLicenseKey {
  code: string;
  plan: LicensePlan;
  status: LicenseKeyStatus;
  createdAt: string;
  expiresAt: string | null;
  boundHwid: string | null;
  activatedBy: string | null;
  activatedAt: string | null;
  note: string;
}

export interface StoredAccount {
  id: string;
  username: string;
  usernameLower: string;
  passwordSalt: string;
  passwordHash: string;
  role: AccountRole;
  licenseCode: string | null;
  plan: LicensePlan;
  expiresAt: string | null;
  hwid: string | null;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthStoreData {
  version: 1;
  keySecretHex?: string;
  sessionSecretHex?: string;
  accounts: StoredAccount[];
  keys: StoredLicenseKey[];
}

export interface PublicSessionUser {
  id: string;
  username: string;
  role: AccountRole;
  plan: LicensePlan;
  keyMasked: string;
  expiresAt: string | null;
  hwid: string;
  loggedInAt: string;
}

export interface PublicLicenseKey {
  code: string;
  plan: LicensePlan;
  status: LicenseKeyStatus;
  createdAt: string;
  expiresAt: string | null;
  boundHwid: string | null;
  activatedBy: string | null;
  activatedAt: string | null;
  note: string;
}

export const PLAN_LABELS: Record<LicensePlan, string> = {
  semanal: 'Semanal (7 dias)',
  mensal: 'Mensal (30 dias)',
  trimestral: 'Trimestral (90 dias)',
  lifetime: 'Lifetime VIP',
};

export const PLAN_TAGS: Record<LicensePlan, '7D' | '30D' | '90D' | 'VIP'> = {
  semanal: '7D',
  mensal: '30D',
  trimestral: '90D',
  lifetime: 'VIP',
};

export const PLAN_DURATION_DAYS: Record<LicensePlan, number | null> = {
  semanal: 7,
  mensal: 30,
  trimestral: 90,
  lifetime: null,
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,32}$/;
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export function normalizeKeyCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function maskLicenseKey(code: string | null): string {
  if (!code) return 'ADMIN-MASTER';
  const clean = normalizeKeyCode(code);
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 8)}••••${clean.slice(-4)}`;
}

export function validateUsername(raw: string): { ok: true; username: string } | { ok: false; error: string } {
  const trimmed = String(raw || '').trim();
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'O usuário deve ter entre 3 e 32 caracteres (apenas letras, números, ".", "_" ou "-").',
    };
  }
  return { ok: true, username: trimmed };
}

export function validatePassword(raw: string): { ok: true; password: string } | { ok: false; error: string } {
  const pwd = String(raw || '');
  if (pwd.length < 6 || pwd.length > 128) {
    return {
      ok: false,
      error: 'A senha deve ter entre 6 e 128 caracteres.',
    };
  }
  return { ok: true, password: pwd };
}

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function randomKeyBlock(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  }
  return out;
}

export interface LicenseEngineOptions {
  storePath?: string | null;
  dbPath?: string | null;
  legacyJsonPath?: string | null;
  sessionSecret?: string;
  keySecret?: string;
  adminEnvKey?: string;
}

interface SignedTokenPayload {
  sub: string;
  jti: string;
  role: AccountRole;
  exp: number;
}

export class LicenseEngine {
  private readonly db: SapekasAuthDatabase;
  private readonly persistEnabled: boolean;
  private readonly sessionSecret: Buffer;
  private readonly keySecret: Buffer;
  private readonly adminEnvKey: string;
  private data: AuthStoreData;

  constructor(options: LicenseEngineOptions = {}) {
    const resolvedDbPath =
      options.dbPath !== undefined ? options.dbPath : options.storePath ?? null;
    this.persistEnabled = resolvedDbPath !== null;
    this.db = new SapekasAuthDatabase({
      dbPath: resolvedDbPath,
      legacyJsonPath: options.legacyJsonPath ?? null,
    });
    this.adminEnvKey = (options.adminEnvKey ?? '').trim();
    this.data = this.db.loadStoreData();

    let dirtyMeta = false;
    if (options.sessionSecret && options.sessionSecret.trim()) {
      this.sessionSecret = Buffer.from(options.sessionSecret.trim(), 'utf8');
    } else if (this.data.sessionSecretHex && /^[a-f0-9]{64}$/i.test(this.data.sessionSecretHex)) {
      this.sessionSecret = Buffer.from(this.data.sessionSecretHex, 'hex');
    } else {
      const generated = crypto.randomBytes(32);
      this.sessionSecret = generated;
      this.data.sessionSecretHex = generated.toString('hex');
      dirtyMeta = true;
    }

    if (options.keySecret && options.keySecret.trim()) {
      this.keySecret = Buffer.from(options.keySecret.trim(), 'utf8');
    } else if (this.data.keySecretHex && /^[a-f0-9]{64}$/i.test(this.data.keySecretHex)) {
      this.keySecret = Buffer.from(this.data.keySecretHex, 'hex');
    } else {
      const generated = crypto.randomBytes(32);
      this.keySecret = generated;
      this.data.keySecretHex = generated.toString('hex');
      dirtyMeta = true;
    }

    if (dirtyMeta && this.persistEnabled) {
      this.saveStore();
    }
  }

  public getStorageMode(): 'sqlite' | 'json' | 'memory' {
    return this.db.getMode();
  }

  public getKeySecretBuffer(): Buffer {
    return Buffer.from(this.keySecret);
  }

  private saveStore(): void {
    if (!this.persistEnabled) return;
    this.db.saveStoreData(this.data);
  }

  public getAuthStatus(): {
    needsAdminSetup: boolean;
    envAdminKeyConfigured: boolean;
  } {
    const hasAdmin = this.data.accounts.some((acc) => acc.role === 'admin');
    const envAdminKeyConfigured = this.adminEnvKey.length > 0;
    return {
      needsAdminSetup: !hasAdmin && !envAdminKeyConfigured,
      envAdminKeyConfigured,
    };
  }

  private toPublicUser(acc: StoredAccount): PublicSessionUser {
    return {
      id: acc.id,
      username: acc.username,
      role: acc.role,
      plan: acc.plan,
      keyMasked: maskLicenseKey(acc.licenseCode),
      expiresAt: acc.expiresAt,
      hwid: acc.hwid ?? 'HWID-LOCAL',
      loggedInAt: acc.lastLoginAt,
    };
  }

  private issueToken(acc: StoredAccount, now = new Date()): string {
    const payload: SignedTokenPayload = {
      sub: acc.id,
      jti: crypto.randomUUID(),
      role: acc.role,
      exp: now.getTime() + TOKEN_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  }

  public verifyBearerToken(
    token: string,
    now = new Date()
  ): { ok: true; user: PublicSessionUser; account: StoredAccount; jti: string } | { ok: false; error: string } {
    const clean = String(token || '').trim();
    const parts = clean.split('.');
    if (parts.length !== 2) {
      return { ok: false, error: 'Sessão inválida.' };
    }
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', this.sessionSecret)
      .update(encoded)
      .digest('base64url');

    if (!timingSafeEqualStrings(sig, expectedSig)) {
      return { ok: false, error: 'Token de sessão inválido.' };
    }

    let payload: SignedTokenPayload;
    try {
      payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTokenPayload;
    } catch {
      return { ok: false, error: 'Token malformado.' };
    }

    if (!payload.sub || !payload.jti || !payload.exp || payload.exp < now.getTime()) {
      return { ok: false, error: 'Sessão expirada. Faça login novamente.' };
    }
    if (this.db.isTokenRevoked(payload.jti)) {
      return { ok: false, error: 'Sessão encerrada.' };
    }

    const account = this.data.accounts.find((a) => a.id === payload.sub);
    if (!account) {
      return { ok: false, error: 'Conta não encontrada.' };
    }

    if (account.role === 'member') {
      const keyRec = this.data.keys.find((k) => k.code === account.licenseCode);
      if (!keyRec || keyRec.status === 'revoked') {
        return { ok: false, error: 'Sua License Key foi revogada pelo administrador.' };
      }
      if (keyRec.expiresAt && new Date(keyRec.expiresAt).getTime() < now.getTime()) {
        return { ok: false, error: 'Sua licença expirou. Renove sua key para continuar.' };
      }
    }

    return { ok: true, user: this.toPublicUser(account), account, jti: payload.jti };
  }

  public revokeToken(jti: string): void {
    this.db.addRevokedToken(jti);
  }

  public bootstrapAdmin(
    input: { username: string; password: string; hwid?: string },
    now = new Date()
  ): { ok: true; token: string; user: PublicSessionUser } | { ok: false; error: string; status: number } {
    const status = this.getAuthStatus();
    if (!status.needsAdminSetup) {
      return {
        ok: false,
        status: 403,
        error: 'A conta administrador já foi configurada neste servidor.',
      };
    }

    const uCheck = validateUsername(input.username);
    if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };
    const pCheck = validatePassword(input.password);
    if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

    const usernameLower = uCheck.username.toLowerCase();
    if (this.data.accounts.some((a) => a.usernameLower === usernameLower)) {
      return { ok: false, status: 409, error: 'Este nome de usuário já está em uso.' };
    }

    const { salt, hash } = hashPassword(pCheck.password);
    const isoNow = now.toISOString();
    const adminAcc: StoredAccount = {
      id: `acc-${crypto.randomUUID()}`,
      username: uCheck.username,
      usernameLower,
      passwordSalt: salt,
      passwordHash: hash,
      role: 'admin',
      licenseCode: null,
      plan: 'lifetime',
      expiresAt: null,
      hwid: String(input.hwid || 'HWID-ADMIN').slice(0, 64),
      createdAt: isoNow,
      lastLoginAt: isoNow,
    };

    this.data.accounts.push(adminAcc);
    this.saveStore();

    const token = this.issueToken(adminAcc, now);
    return { ok: true, token, user: this.toPublicUser(adminAcc) };
  }

  public claimAdminWithEnvKey(
    input: { adminKey: string; username: string; password: string; hwid?: string },
    now = new Date()
  ): { ok: true; token: string; user: PublicSessionUser } | { ok: false; error: string; status: number } {
    if (!this.adminEnvKey) {
      return {
        ok: false,
        status: 403,
        error: 'SAPEKAS_ADMIN_KEY não está configurada no servidor.',
      };
    }
    const candidate = String(input.adminKey || '').trim();
    if (!candidate || !timingSafeEqualStrings(candidate, this.adminEnvKey)) {
      return {
        ok: false,
        status: 401,
        error: 'Master Key de administrador inválida.',
      };
    }

    const uCheck = validateUsername(input.username);
    if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };
    const pCheck = validatePassword(input.password);
    if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

    const usernameLower = uCheck.username.toLowerCase();
    const { salt, hash } = hashPassword(pCheck.password);
    const isoNow = now.toISOString();

    const existingAdmin = this.data.accounts.find((a) => a.role === 'admin');
    let target: StoredAccount;
    if (existingAdmin) {
      const conflict = this.data.accounts.find(
        (a) => a.usernameLower === usernameLower && a.id !== existingAdmin.id
      );
      if (conflict) {
        return { ok: false, status: 409, error: 'Este nome de usuário pertence a outra conta.' };
      }
      existingAdmin.username = uCheck.username;
      existingAdmin.usernameLower = usernameLower;
      existingAdmin.passwordSalt = salt;
      existingAdmin.passwordHash = hash;
      existingAdmin.hwid = String(input.hwid || existingAdmin.hwid || 'HWID-ADMIN').slice(0, 64);
      existingAdmin.lastLoginAt = isoNow;
      target = existingAdmin;
    } else {
      if (this.data.accounts.some((a) => a.usernameLower === usernameLower)) {
        return { ok: false, status: 409, error: 'Este nome de usuário já está em uso.' };
      }
      target = {
        id: `acc-${crypto.randomUUID()}`,
        username: uCheck.username,
        usernameLower,
        passwordSalt: salt,
        passwordHash: hash,
        role: 'admin',
        licenseCode: null,
        plan: 'lifetime',
        expiresAt: null,
        hwid: String(input.hwid || 'HWID-ADMIN').slice(0, 64),
        createdAt: isoNow,
        lastLoginAt: isoNow,
      };
      this.data.accounts.push(target);
    }

    this.saveStore();
    const token = this.issueToken(target, now);
    return { ok: true, token, user: this.toPublicUser(target) };
  }

  private signKeySuffix(planTag: string, randBlock: string): string {
    const digest = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${planTag}::${randBlock}`)
      .digest();
    let out = '';
    for (let i = 0; i < 4; i += 1) {
      out += KEY_ALPHABET[digest[i] % KEY_ALPHABET.length];
    }
    return out;
  }

  public generateKeys(
    params: { plan: LicensePlan; quantity: number; note?: string },
    now = new Date()
  ): PublicLicenseKey[] {
    const validPlans: LicensePlan[] = ['semanal', 'mensal', 'trimestral', 'lifetime'];
    const plan: LicensePlan = validPlans.includes(params.plan) ? params.plan : 'mensal';
    const qty = Math.max(1, Math.min(25, Math.round(Number(params.quantity) || 1)));
    const planTag = PLAN_TAGS[plan];
    const durationDays = PLAN_DURATION_DAYS[plan];
    const isoNow = now.toISOString();
    const expiresAt =
      durationDays === null
        ? null
        : new Date(now.getTime() + durationDays * MS_PER_DAY).toISOString();
    const noteClean = String(params.note || '').trim().slice(0, 120);

    const existing = new Set(this.data.keys.map((k) => k.code));
    const created: StoredLicenseKey[] = [];

    for (let i = 0; i < qty; i += 1) {
      let code = '';
      for (let attempt = 0; attempt < 16; attempt += 1) {
        const randA = randomKeyBlock(4);
        const randB = randomKeyBlock(4);
        const sig = this.signKeySuffix(planTag, `${randA}-${randB}`);
        const candidate = `SPK-${planTag}-${randA}-${randB}-${sig}`;
        if (!existing.has(candidate)) {
          code = candidate;
          existing.add(candidate);
          break;
        }
      }
      if (!code) continue;

      const record: StoredLicenseKey = {
        code,
        plan,
        status: 'available',
        createdAt: isoNow,
        expiresAt,
        boundHwid: null,
        activatedBy: null,
        activatedAt: null,
        note: noteClean || `Gerada para cliente (${PLAN_LABELS[plan]})`,
      };
      created.push(record);
    }

    this.data.keys = [...created, ...this.data.keys];
    this.saveStore();
    return created.map((k) => ({ ...k }));
  }

  public listKeys(now = new Date()): PublicLicenseKey[] {
    return this.data.keys.map((k) => {
      let status = k.status;
      if (status !== 'revoked' && k.expiresAt && new Date(k.expiresAt).getTime() < now.getTime()) {
        status = 'expired';
      }
      return { ...k, status };
    });
  }

  public activateAccountWithKey(
    input: { keyCode: string; username: string; password: string; hwid: string },
    now = new Date()
  ): { ok: true; token: string; user: PublicSessionUser } | { ok: false; error: string; status: number } {
    const code = normalizeKeyCode(input.keyCode);
    if (!code) {
      return { ok: false, status: 400, error: 'Informe sua License Key para ativar o login e senha.' };
    }

    const uCheck = validateUsername(input.username);
    if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };
    const pCheck = validatePassword(input.password);
    if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

    const keyRec = this.data.keys.find((k) => k.code === code);
    if (!keyRec) {
      return {
        ok: false,
        status: 404,
        error: 'License Key não encontrada. Verifique o código enviado pelo administrador.',
      };
    }

    if (keyRec.status === 'revoked') {
      return { ok: false, status: 403, error: 'Esta License Key foi revogada pelo administrador.' };
    }

    if (keyRec.expiresAt && new Date(keyRec.expiresAt).getTime() < now.getTime()) {
      return { ok: false, status: 403, error: 'Esta License Key já expirou.' };
    }

    if (keyRec.activatedBy) {
      return {
        ok: false,
        status: 409,
        error: 'Esta License Key já foi ativada em uma conta. Use a aba "Entrar" com seu usuário e senha.',
      };
    }

    const usernameLower = uCheck.username.toLowerCase();
    if (this.data.accounts.some((a) => a.usernameLower === usernameLower)) {
      return {
        ok: false,
        status: 409,
        error: 'Este nome de usuário já existe. Escolha outro usuário para vincular à sua key.',
      };
    }

    const hwidClean = String(input.hwid || 'HWID-LOCAL').trim().slice(0, 64) || 'HWID-LOCAL';
    const { salt, hash } = hashPassword(pCheck.password);
    const isoNow = now.toISOString();

    const account: StoredAccount = {
      id: `acc-${crypto.randomUUID()}`,
      username: uCheck.username,
      usernameLower,
      passwordSalt: salt,
      passwordHash: hash,
      role: 'member',
      licenseCode: keyRec.code,
      plan: keyRec.plan,
      expiresAt: keyRec.expiresAt,
      hwid: hwidClean,
      createdAt: isoNow,
      lastLoginAt: isoNow,
    };

    keyRec.status = 'active';
    keyRec.activatedBy = uCheck.username;
    keyRec.activatedAt = isoNow;
    keyRec.boundHwid = hwidClean;

    this.data.accounts.push(account);
    this.saveStore();

    const token = this.issueToken(account, now);
    return { ok: true, token, user: this.toPublicUser(account) };
  }

  public authenticateWithKeyOnly(
    input: { keyCode: string; hwid: string },
    now = new Date()
  ): { ok: true; token: string; user: PublicSessionUser } | { ok: false; error: string; status: number } {
    const code = normalizeKeyCode(input.keyCode);
    if (!code) {
      return { ok: false, status: 400, error: 'Informe sua License Key.' };
    }

    const keyRec = this.data.keys.find((k) => k.code === code);
    if (!keyRec) {
      return {
        ok: false,
        status: 404,
        error: 'License Key não encontrada. Verifique o código enviado pelo administrador.',
      };
    }

    if (keyRec.status === 'revoked') {
      return { ok: false, status: 403, error: 'Esta License Key foi revogada pelo administrador.' };
    }

    if (keyRec.expiresAt && new Date(keyRec.expiresAt).getTime() < now.getTime()) {
      return { ok: false, status: 403, error: 'Esta License Key já expirou.' };
    }

    const hwidClean = String(input.hwid || 'HWID-LOCAL').trim().slice(0, 64) || 'HWID-LOCAL';
    if (keyRec.boundHwid && keyRec.boundHwid !== hwidClean) {
      return {
        ok: false,
        status: 403,
        error: 'Esta License Key está vinculada a outro computador (HWID). Peça o reset de HWID ao administrador.',
      };
    }

    const isoNow = now.toISOString();
    let account = this.data.accounts.find((a) => a.licenseCode === keyRec.code);

    if (!account) {
      const codeTail = code.replace(/-/g, '').slice(-4) || 'USER';
      let candidate = `Cliente-${codeTail}`;
      if (this.data.accounts.some((a) => a.usernameLower === candidate.toLowerCase())) {
        candidate = `Cliente-${codeTail}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      }
      const { salt, hash } = hashPassword(crypto.randomBytes(24).toString('hex'));
      account = {
        id: `acc-${crypto.randomUUID()}`,
        username: candidate,
        usernameLower: candidate.toLowerCase(),
        passwordSalt: salt,
        passwordHash: hash,
        role: 'member',
        licenseCode: keyRec.code,
        plan: keyRec.plan,
        expiresAt: keyRec.expiresAt,
        hwid: hwidClean,
        createdAt: isoNow,
        lastLoginAt: isoNow,
      };
      this.data.accounts.push(account);
    } else {
      account.hwid = hwidClean;
      account.lastLoginAt = isoNow;
      account.plan = keyRec.plan;
      account.expiresAt = keyRec.expiresAt;
    }

    keyRec.status = 'active';
    if (!keyRec.boundHwid) {
      keyRec.boundHwid = hwidClean;
    }
    if (!keyRec.activatedBy) {
      keyRec.activatedBy = account.username;
    }
    if (!keyRec.activatedAt) {
      keyRec.activatedAt = isoNow;
    }

    this.saveStore();
    const token = this.issueToken(account, now);
    return { ok: true, token, user: this.toPublicUser(account) };
  }

  public loginWithPassword(
    input: { username: string; password: string; hwid: string },
    now = new Date()
  ): { ok: true; token: string; user: PublicSessionUser } | { ok: false; error: string; status: number } {
    const usernameClean = String(input.username || '').trim();
    const passwordRaw = String(input.password || '');

    if (!usernameClean || !passwordRaw) {
      return { ok: false, status: 400, error: 'Preencha usuário e senha para entrar.' };
    }

    const account = this.data.accounts.find((a) => a.usernameLower === usernameClean.toLowerCase());
    if (!account || !verifyPassword(passwordRaw, account.passwordSalt, account.passwordHash)) {
      return { ok: false, status: 401, error: 'Usuário ou senha incorretos.' };
    }

    const hwidClean = String(input.hwid || 'HWID-LOCAL').trim().slice(0, 64) || 'HWID-LOCAL';

    if (account.role === 'member') {
      const keyRec = this.data.keys.find((k) => k.code === account.licenseCode);
      if (!keyRec || keyRec.status === 'revoked') {
        return { ok: false, status: 403, error: 'Sua licença foi revogada pelo administrador.' };
      }
      if (keyRec.expiresAt && new Date(keyRec.expiresAt).getTime() < now.getTime()) {
        return { ok: false, status: 403, error: 'Sua licença expirou. Ative uma nova key.' };
      }
      if (keyRec.boundHwid && keyRec.boundHwid !== hwidClean) {
        return {
          ok: false,
          status: 403,
          error: 'Esta licença está vinculada a outro computador (HWID). Peça o reset de HWID ao administrador.',
        };
      }
      if (!keyRec.boundHwid) {
        keyRec.boundHwid = hwidClean;
        account.hwid = hwidClean;
      }
    } else {
      account.hwid = hwidClean;
    }

    account.lastLoginAt = now.toISOString();
    this.saveStore();

    const token = this.issueToken(account, now);
    return { ok: true, token, user: this.toPublicUser(account) };
  }

  public toggleKeyRevocation(codeRaw: string): { ok: true; key: PublicLicenseKey } | { ok: false; error: string } {
    const code = normalizeKeyCode(codeRaw);
    const keyRec = this.data.keys.find((k) => k.code === code);
    if (!keyRec) {
      return { ok: false, error: 'License Key não encontrada.' };
    }
    if (keyRec.status === 'revoked') {
      keyRec.status = keyRec.activatedBy ? 'active' : 'available';
    } else {
      keyRec.status = 'revoked';
    }
    this.saveStore();
    return { ok: true, key: { ...keyRec } };
  }

  public resetKeyHwid(codeRaw: string): { ok: true; key: PublicLicenseKey } | { ok: false; error: string } {
    const code = normalizeKeyCode(codeRaw);
    const keyRec = this.data.keys.find((k) => k.code === code);
    if (!keyRec) {
      return { ok: false, error: 'License Key não encontrada.' };
    }
    keyRec.boundHwid = null;
    const acc = this.data.accounts.find((a) => a.licenseCode === code);
    if (acc) {
      acc.hwid = null;
    }
    this.saveStore();
    return { ok: true, key: { ...keyRec } };
  }
}
