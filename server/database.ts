import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { AuthStoreData, StoredAccount, StoredLicenseKey } from './licenseEngine.ts';

const require = createRequire(import.meta.url);

interface SqliteStatementLike {
  run: (...args: unknown[]) => unknown;
  get: (...args: unknown[]) => Record<string, unknown> | undefined;
  all: (...args: unknown[]) => Record<string, unknown>[];
}

interface SqliteDatabaseLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatementLike;
  close?: () => void;
}

function tryOpenSqlite(targetPath: string): SqliteDatabaseLike | null {
  try {
    const mod = require('node:sqlite') as {
      DatabaseSync?: new (path: string) => SqliteDatabaseLike;
    };
    if (!mod?.DatabaseSync) return null;
    if (targetPath !== ':memory:') {
      fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    }
    return new mod.DatabaseSync(targetPath);
  } catch {
    return null;
  }
}

export class SapekasAuthDatabase {
  private readonly dbPath: string | null;
  private readonly legacyJsonPath: string | null;
  private readonly db: SqliteDatabaseLike | null;
  private readonly mode: 'sqlite' | 'json' | 'memory';
  private memoryRevoked = new Set<string>();

  constructor(options: { dbPath?: string | null; legacyJsonPath?: string | null } = {}) {
    this.dbPath = options.dbPath ?? null;
    this.legacyJsonPath = options.legacyJsonPath ?? null;

    if (this.dbPath === null) {
      const memDb = tryOpenSqlite(':memory:');
      this.db = memDb;
      this.mode = memDb ? 'sqlite' : 'memory';
    } else {
      const fileDb = tryOpenSqlite(this.dbPath);
      this.db = fileDb;
      this.mode = fileDb ? 'sqlite' : 'json';
    }

    if (this.db) {
      this.initSqliteSchema();
      this.migrateLegacyJsonIfNeeded();
    }
  }

  public getMode(): 'sqlite' | 'json' | 'memory' {
    return this.mode;
  }

  private initSqliteSchema(): void {
    if (!this.db) return;
    if (this.dbPath !== null) {
      try {
        this.db.exec('PRAGMA journal_mode = WAL;');
      } catch {
        // Ignore WAL errors on constrained filesystems
      }
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        username_lower TEXT UNIQUE NOT NULL,
        password_salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL,
        license_code TEXT,
        plan TEXT NOT NULL,
        expires_at TEXT,
        hwid TEXT,
        created_at TEXT NOT NULL,
        last_login_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS license_keys (
        code TEXT PRIMARY KEY,
        plan TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at TEXT,
        bound_hwid TEXT,
        activated_by TEXT,
        activated_at TEXT,
        note TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS revoked_tokens (
        jti TEXT PRIMARY KEY,
        exp_epoch INTEGER NOT NULL
      );
    `);
  }

  private migrateLegacyJsonIfNeeded(): void {
    if (!this.db || !this.legacyJsonPath || !fs.existsSync(this.legacyJsonPath)) {
      return;
    }
    const accRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM accounts').get();
    const keyRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM license_keys').get();
    const accCount = Number(accRow?.cnt ?? 0);
    const keyCount = Number(keyRow?.cnt ?? 0);
    if (accCount > 0 || keyCount > 0) return;

    try {
      const raw = fs.readFileSync(this.legacyJsonPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      if (parsed.keySecretHex) {
        this.setMeta('key_secret_hex', parsed.keySecretHex);
      }
      if (parsed.sessionSecretHex) {
        this.setMeta('session_secret_hex', parsed.sessionSecretHex);
      }
      this.saveStoreData({
        version: 1,
        keySecretHex: parsed.keySecretHex,
        sessionSecretHex: parsed.sessionSecretHex,
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        keys: Array.isArray(parsed.keys) ? parsed.keys : [],
      });
    } catch {
      // Ignore unreadable legacy file
    }
  }

  public getMeta(key: string): string | undefined {
    if (this.db) {
      const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
      return typeof row?.value === 'string' ? row.value : undefined;
    }
    if (this.legacyJsonPath && fs.existsSync(this.legacyJsonPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.legacyJsonPath, 'utf8')) as Partial<AuthStoreData>;
        if (key === 'key_secret_hex') return parsed.keySecretHex;
        if (key === 'session_secret_hex') return parsed.sessionSecretHex;
      } catch {
        // Ignore read failure
      }
    }
    return undefined;
  }

  public setMeta(key: string, value: string): void {
    if (this.db) {
      this.db
        .prepare(
          'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        )
        .run(key, value);
    }
  }

  public loadStoreData(): AuthStoreData {
    if (this.db) {
      const accRows = this.db
        .prepare(
          'SELECT id, username, username_lower, password_salt, password_hash, role, license_code, plan, expires_at, hwid, created_at, last_login_at FROM accounts'
        )
        .all();
      const keyRows = this.db
        .prepare(
          'SELECT code, plan, status, created_at, expires_at, bound_hwid, activated_by, activated_at, note FROM license_keys ORDER BY rowid ASC'
        )
        .all();

      const accounts: StoredAccount[] = accRows.map((r) => ({
        id: String(r.id),
        username: String(r.username),
        usernameLower: String(r.username_lower),
        passwordSalt: String(r.password_salt),
        passwordHash: String(r.password_hash),
        role: r.role === 'admin' ? 'admin' : 'member',
        licenseCode: typeof r.license_code === 'string' ? r.license_code : null,
        plan: String(r.plan) as StoredAccount['plan'],
        expiresAt: typeof r.expires_at === 'string' ? r.expires_at : null,
        hwid: typeof r.hwid === 'string' ? r.hwid : null,
        createdAt: String(r.created_at),
        lastLoginAt: String(r.last_login_at),
      }));

      const keys: StoredLicenseKey[] = keyRows.map((r) => ({
        code: String(r.code),
        plan: String(r.plan) as StoredLicenseKey['plan'],
        status: String(r.status) as StoredLicenseKey['status'],
        createdAt: String(r.created_at),
        expiresAt: typeof r.expires_at === 'string' ? r.expires_at : null,
        boundHwid: typeof r.bound_hwid === 'string' ? r.bound_hwid : null,
        activatedBy: typeof r.activated_by === 'string' ? r.activated_by : null,
        activatedAt: typeof r.activated_at === 'string' ? r.activated_at : null,
        note: String(r.note ?? ''),
      }));

      return {
        version: 1,
        keySecretHex: this.getMeta('key_secret_hex'),
        sessionSecretHex: this.getMeta('session_secret_hex'),
        accounts,
        keys,
      };
    }

    const jsonTarget = this.dbPath ?? this.legacyJsonPath;
    if (!jsonTarget) {
      return { version: 1, accounts: [], keys: [] };
    }
    try {
      if (fs.existsSync(jsonTarget)) {
        const parsed = JSON.parse(fs.readFileSync(jsonTarget, 'utf8')) as Partial<AuthStoreData>;
        if (Array.isArray(parsed.accounts) && Array.isArray(parsed.keys)) {
          return {
            version: 1,
            keySecretHex: typeof parsed.keySecretHex === 'string' ? parsed.keySecretHex : undefined,
            sessionSecretHex:
              typeof parsed.sessionSecretHex === 'string' ? parsed.sessionSecretHex : undefined,
            accounts: parsed.accounts,
            keys: parsed.keys,
          };
        }
      }
    } catch {
      // Fallback empty
    }
    return { version: 1, accounts: [], keys: [] };
  }

  public saveStoreData(data: AuthStoreData): void {
    if (this.db) {
      this.db.exec('BEGIN IMMEDIATE;');
      try {
        if (data.keySecretHex) this.setMeta('key_secret_hex', data.keySecretHex);
        if (data.sessionSecretHex) this.setMeta('session_secret_hex', data.sessionSecretHex);

        this.db.exec('DELETE FROM accounts; DELETE FROM license_keys;');

        const insertAcc = this.db.prepare(`
          INSERT INTO accounts (
            id, username, username_lower, password_salt, password_hash,
            role, license_code, plan, expires_at, hwid, created_at, last_login_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const a of data.accounts) {
          insertAcc.run(
            a.id,
            a.username,
            a.usernameLower,
            a.passwordSalt,
            a.passwordHash,
            a.role,
            a.licenseCode,
            a.plan,
            a.expiresAt,
            a.hwid,
            a.createdAt,
            a.lastLoginAt
          );
        }

        const insertKey = this.db.prepare(`
          INSERT INTO license_keys (
            code, plan, status, created_at, expires_at,
            bound_hwid, activated_by, activated_at, note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const k of data.keys) {
          insertKey.run(
            k.code,
            k.plan,
            k.status,
            k.createdAt,
            k.expiresAt,
            k.boundHwid,
            k.activatedBy,
            k.activatedAt,
            k.note
          );
        }

        this.db.exec('COMMIT;');
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }
      return;
    }

    const jsonTarget = this.dbPath ?? this.legacyJsonPath;
    if (!jsonTarget) return;
    fs.mkdirSync(path.dirname(jsonTarget), { recursive: true });
    const tmp = `${jsonTarget}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, jsonTarget);
  }

  public addRevokedToken(jti: string, expEpoch = Date.now() + 24 * 60 * 60 * 1000): void {
    this.memoryRevoked.add(jti);
    if (this.db) {
      this.db
        .prepare('INSERT OR IGNORE INTO revoked_tokens (jti, exp_epoch) VALUES (?, ?)')
        .run(jti, expEpoch);
      // Prune expired revocations opportunistically
      this.db.prepare('DELETE FROM revoked_tokens WHERE exp_epoch < ?').run(Date.now());
    }
  }

  public isTokenRevoked(jti: string): boolean {
    if (this.memoryRevoked.has(jti)) return true;
    if (this.db) {
      const row = this.db.prepare('SELECT jti FROM revoked_tokens WHERE jti = ?').get(jti);
      if (row?.jti) {
        this.memoryRevoked.add(jti);
        return true;
      }
    }
    return false;
  }
}
