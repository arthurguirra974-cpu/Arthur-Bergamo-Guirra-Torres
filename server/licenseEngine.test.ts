import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { SapekasAuthDatabase } from './database';
import { LicenseEngine } from './licenseEngine';

test('first-run admin bootstrap succeeds once and locks itself immediately', () => {
  const engine = new LicenseEngine({ storePath: null });
  assert.equal(engine.getAuthStatus().needsAdminSetup, true);

  const first = engine.bootstrapAdmin({
    username: 'dono_spk',
    password: 'StrongPassword!123',
    hwid: 'HWID-OWNER-01',
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.user.role, 'admin');
  assert.equal(first.user.username, 'dono_spk');
  assert.equal(engine.getAuthStatus().needsAdminSetup, false);

  const second = engine.bootstrapAdmin({
    username: 'attacker',
    password: 'AnotherPassword!123',
  });
  assert.equal(second.ok, false);
  if (!second.ok) {
    assert.equal(second.status, 403);
  }
});

test('admin generates key, member activates login+password with key, and logs in cleanly', () => {
  const now = new Date('2026-11-26T12:00:00Z');
  const engine = new LicenseEngine({ storePath: null });
  const boot = engine.bootstrapAdmin({
    username: 'admin_spk',
    password: 'AdminPass2026!',
  }, now);
  assert.equal(boot.ok, true);

  const generated = engine.generateKeys({ plan: 'mensal', quantity: 2, note: 'Discord #99' }, now);
  assert.equal(generated.length, 2);
  const keyCode = generated[0].code;
  assert.match(keyCode, /^SPK-30D-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  // Member activates login + password using the generated key
  const act = engine.activateAccountWithKey(
    {
      keyCode: keyCode.toLowerCase(),
      username: 'Player_TY',
      password: 'MySecretPassword99',
      hwid: 'HWID-PC-ALPHA',
    },
    now
  );
  assert.equal(act.ok, true);
  if (!act.ok) return;
  assert.equal(act.user.role, 'member');
  assert.equal(act.user.username, 'Player_TY');
  assert.equal(act.user.plan, 'mensal');

  // Re-using the same key for another user fails
  const reuse = engine.activateAccountWithKey(
    {
      keyCode,
      username: 'OtherUser',
      password: 'OtherPassword99',
      hwid: 'HWID-PC-BETA',
    },
    now
  );
  assert.equal(reuse.ok, false);

  // Member can sign in again with username + password on same HWID
  const loginOk = engine.loginWithPassword(
    {
      username: 'player_ty',
      password: 'MySecretPassword99',
      hwid: 'HWID-PC-ALPHA',
    },
    now
  );
  assert.equal(loginOk.ok, true);

  // Wrong password fails
  const wrongPwd = engine.loginWithPassword(
    {
      username: 'player_ty',
      password: 'WrongPassword',
      hwid: 'HWID-PC-ALPHA',
    },
    now
  );
  assert.equal(wrongPwd.ok, false);

  // Different HWID fails until admin resets HWID
  const diffPc = engine.loginWithPassword(
    {
      username: 'player_ty',
      password: 'MySecretPassword99',
      hwid: 'HWID-PC-NEW',
    },
    now
  );
  assert.equal(diffPc.ok, false);

  const resetRes = engine.resetKeyHwid(keyCode);
  assert.equal(resetRes.ok, true);

  const loginAfterReset = engine.loginWithPassword(
    {
      username: 'player_ty',
      password: 'MySecretPassword99',
      hwid: 'HWID-PC-NEW',
    },
    now
  );
  assert.equal(loginAfterReset.ok, true);
});

test('key revocation immediately invalidates member token and blocks login; logout revokes token', () => {
  const now = new Date('2026-11-26T12:00:00Z');
  const engine = new LicenseEngine({ storePath: null });
  engine.bootstrapAdmin({ username: 'admin1', password: 'AdminPassword1!' }, now);
  const [key] = engine.generateKeys({ plan: 'semanal', quantity: 1 }, now);

  const act = engine.activateAccountWithKey(
    {
      keyCode: key.code,
      username: 'client01',
      password: 'ClientPassword1!',
      hwid: 'HWID-01',
    },
    now
  );
  assert.equal(act.ok, true);
  if (!act.ok) return;

  const verifyBefore = engine.verifyBearerToken(act.token, now);
  assert.equal(verifyBefore.ok, true);

  // Revoke key -> active token is immediately rejected
  engine.toggleKeyRevocation(key.code);
  const verifyRevoked = engine.verifyBearerToken(act.token, now);
  assert.equal(verifyRevoked.ok, false);

  // Reactivate key -> token works again until explicit logout
  engine.toggleKeyRevocation(key.code);
  const verifyReactivated = engine.verifyBearerToken(act.token, now);
  assert.equal(verifyReactivated.ok, true);
  if (!verifyReactivated.ok) return;

  engine.revokeToken(verifyReactivated.jti);
  const verifyAfterLogout = engine.verifyBearerToken(act.token, now);
  assert.equal(verifyAfterLogout.ok, false);

  // Expiration check (10 days after 7-day key issue)
  const expiredDate = new Date('2026-12-10T12:00:00Z');
  const loginExpired = engine.loginWithPassword(
    { username: 'client01', password: 'ClientPassword1!', hwid: 'HWID-01' },
    expiredDate
  );
  assert.equal(loginExpired.ok, false);
});

test('client key-only login authenticates with single key, binds HWID, supports repeat logins, and respects reset/revoke', () => {
  const now = new Date('2026-11-26T12:00:00Z');
  const engine = new LicenseEngine({ storePath: null });
  engine.bootstrapAdmin({ username: 'admin_keyonly', password: 'AdminPassword1!' }, now);
  const [key] = engine.generateKeys({ plan: 'mensal', quantity: 1 }, now);

  // Unknown or blank key fails
  const emptyRes = engine.authenticateWithKeyOnly({ keyCode: '   ', hwid: 'HWID-CLIENT-A' }, now);
  assert.equal(emptyRes.ok, false);
  const unknownRes = engine.authenticateWithKeyOnly({ keyCode: 'SPK-30D-NONE-NONE-NONE', hwid: 'HWID-CLIENT-A' }, now);
  assert.equal(unknownRes.ok, false);

  // First login with key only succeeds and creates member session bound to HWID-CLIENT-A
  const firstRes = engine.authenticateWithKeyOnly({ keyCode: key.code.toLowerCase(), hwid: 'HWID-CLIENT-A' }, now);
  assert.equal(firstRes.ok, true);
  if (!firstRes.ok) return;
  assert.equal(firstRes.user.role, 'member');
  assert.equal(firstRes.user.plan, 'mensal');
  assert.equal(firstRes.user.hwid, 'HWID-CLIENT-A');

  // Repeat login with the same key on the same PC reuses the same member account
  const repeatRes = engine.authenticateWithKeyOnly({ keyCode: key.code, hwid: 'HWID-CLIENT-A' }, now);
  assert.equal(repeatRes.ok, true);
  if (!repeatRes.ok) return;
  assert.equal(repeatRes.user.id, firstRes.user.id);

  // Different PC is blocked until admin resets HWID
  const blockedRes = engine.authenticateWithKeyOnly({ keyCode: key.code, hwid: 'HWID-CLIENT-B' }, now);
  assert.equal(blockedRes.ok, false);

  engine.resetKeyHwid(key.code);
  const afterResetRes = engine.authenticateWithKeyOnly({ keyCode: key.code, hwid: 'HWID-CLIENT-B' }, now);
  assert.equal(afterResetRes.ok, true);

  // Revocation blocks key-only login
  engine.toggleKeyRevocation(key.code);
  const revokedRes = engine.authenticateWithKeyOnly({ keyCode: key.code, hwid: 'HWID-CLIENT-B' }, now);
  assert.equal(revokedRes.ok, false);
});

test('persists state in SQLite database and migrates legacy JSON auth store cleanly', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sapekas-sqlite-test-'));
  const dbPath = path.join(tmpDir, 'sapekas.db');
  const legacyJsonPath = path.join(tmpDir, 'sapekas-auth.json');

  try {
    // 1. Seed an initial SQLite database and export its JSON shape as a legacy store file
    const now = new Date('2026-11-26T12:00:00Z');
    const seedDbPath = path.join(tmpDir, 'seed.db');
    const seedEngine = new LicenseEngine({ dbPath: seedDbPath });
    const boot = seedEngine.bootstrapAdmin({ username: 'legacy_admin', password: 'LegacyPassword123!' }, now);
    assert.equal(boot.ok, true);
    const [k1] = seedEngine.generateKeys({ plan: 'mensal', quantity: 1, note: 'Migrated key' }, now);

    const seedDbReader = new SapekasAuthDatabase({ dbPath: seedDbPath });
    const exported = seedDbReader.loadStoreData();
    fs.writeFileSync(
      legacyJsonPath,
      JSON.stringify({
        version: 1,
        keySecretHex: seedDbReader.getMeta('key_secret_hex'),
        sessionSecretHex: seedDbReader.getMeta('session_secret_hex'),
        accounts: exported.accounts,
        keys: exported.keys,
      }),
      'utf8'
    );

    // 2. Open SQLite-backed LicenseEngine pointing to dbPath + legacyJsonPath
    const sqliteEngine = new LicenseEngine({ dbPath, legacyJsonPath });
    assert.equal(sqliteEngine.getStorageMode(), 'sqlite');
    assert.equal(fs.existsSync(dbPath), true);
    assert.equal(sqliteEngine.getAuthStatus().needsAdminSetup, false);

    // Admin login works against migrated SQLite row
    const adminLogin = sqliteEngine.loginWithPassword({
      username: 'legacy_admin',
      password: 'LegacyPassword123!',
      hwid: 'HWID-ADMIN-PC',
    }, now);
    assert.equal(adminLogin.ok, true);
    if (!adminLogin.ok) return;
    assert.equal(adminLogin.user.role, 'admin');

    // Client key migrated from JSON authenticates and persists across a fresh LicenseEngine instance
    const clientLogin = sqliteEngine.authenticateWithKeyOnly({ keyCode: k1.code, hwid: 'HWID-CLIENT-SQL' }, now);
    assert.equal(clientLogin.ok, true);
    if (!clientLogin.ok) return;

    // 3. Reopen SQLite DB from disk in a brand new instance and confirm tokens/revocations/keys persisted
    const reopened = new LicenseEngine({ dbPath });
    assert.equal(reopened.getStorageMode(), 'sqlite');
    const verifyToken = reopened.verifyBearerToken(clientLogin.token, now);
    assert.equal(verifyToken.ok, true);

    const listedKeys = reopened.listKeys();
    assert.equal(listedKeys.length, 1);
    assert.equal(listedKeys[0].boundHwid, 'HWID-CLIENT-SQL');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});


