import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDiscordDeliveryMessage,
  formatLicenseDate,
  generateDeviceHwid,
  maskLicenseKey,
  normalizeKeyCode,
  type LicenseKeyRecord,
} from './licenseAuth';

test('normalizeKeyCode strips whitespace and invalid characters cleanly', () => {
  assert.equal(normalizeKeyCode('  spk-30d-ab12-cd34-ef56  '), 'SPK-30D-AB12-CD34-EF56');
  assert.equal(normalizeKeyCode('spk_vip@1234!'), 'SPKVIP1234');
});

test('maskLicenseKey hides middle characters and handles admin accounts', () => {
  assert.equal(maskLicenseKey('SPK-30D-AB12-CD34-EF56'), 'SPK-30D-••••EF56');
  assert.equal(maskLicenseKey(null), 'ADMIN-MASTER');
});

test('generateDeviceHwid produces deterministic HWID format', () => {
  const a = generateDeviceHwid('TEST-SEED-1');
  const b = generateDeviceHwid('TEST-SEED-1');
  const c = generateDeviceHwid('TEST-SEED-2');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^HWID-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
});

test('formatLicenseDate and buildDiscordDeliveryMessage format key delivery cleanly', () => {
  assert.equal(formatLicenseDate(null), 'Sem expiração (Vitalícia)');
  const sampleKey: LicenseKeyRecord = {
    code: 'SPK-VIP-ABCD-EFGH-JKLM',
    plan: 'lifetime',
    status: 'available',
    createdAt: '2026-11-26T10:00:00Z',
    expiresAt: null,
    boundHwid: null,
    activatedBy: null,
    activatedAt: null,
    note: 'VIP',
  };
  const msg = buildDiscordDeliveryMessage(sampleKey);
  assert.match(msg, /Sapekas Optimizer/);
  assert.match(msg, /SPK-VIP-ABCD-EFGH-JKLM/);
  assert.match(msg, /cole sua License Key e clique em Entrar/);
});
