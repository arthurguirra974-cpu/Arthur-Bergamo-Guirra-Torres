import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNativeDns,
  applyNativeOptimization,
  applyNativeRamPreset,
  runNativeCleanup,
  validateCleanupIds,
  validateDnsPresetId,
  validateOptimizationId,
  validateRamPresetGb,
} from './nativeDesktopBridge';

test('validateOptimizationId allows known tweaks and rejects unknown or malicious IDs', () => {
  assert.equal(validateOptimizationId('power-high-perf'), true);
  assert.equal(validateOptimizationId('mouse-1to1'), true);
  assert.equal(validateOptimizationId('nonexistent-id'), false);
  assert.equal(validateOptimizationId('power-high-perf && calc'), false);
});

test('validateRamPresetGb accepts only allowed RAM presets', () => {
  assert.equal(validateRamPresetGb(16), true);
  assert.equal(validateRamPresetGb(32), true);
  assert.equal(validateRamPresetGb(128), false);
  assert.equal(validateRamPresetGb(-4), false);
});

test('validateDnsPresetId and validateCleanupIds filter strictly by allowlist', () => {
  assert.equal(validateDnsPresetId('cloudflare'), true);
  assert.equal(validateDnsPresetId('winsock-reset'), true);
  assert.equal(validateDnsPresetId('8.8.8.8; rm -rf'), false);

  const cleaned = validateCleanupIds(['clean-user-temp', 'evil-target', 'clean-dns']);
  assert.deepEqual(cleaned, ['clean-user-temp', 'clean-dns']);
});

test('native execution helpers reject invalid IDs before execution', async () => {
  const badOpt = await applyNativeOptimization('invalid-tweak');
  assert.equal(badOpt.ok, false);

  const badRam = await applyNativeRamPreset(999 as 16);
  assert.equal(badRam.ok, false);

  const badDns = await applyNativeDns('custom-bad' as 'cloudflare');
  assert.equal(badDns.ok, false);

  const badCleanup = await runNativeCleanup(['invalid-cleanup']);
  assert.equal(badCleanup.ok, false);
});
