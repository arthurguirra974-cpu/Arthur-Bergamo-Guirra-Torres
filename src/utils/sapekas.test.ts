import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GAME_PROFILES, SAPEKAS_TWEAKS } from '../data/sapekasData';
import {
  buildAutoGpuScript,
  buildDesktopAppLauncherBat,
  buildRamRegistryTweaks,
  buildRestoreAllScript,
  buildSystemRepairScript,
  buildWindowsExecutableScript,
  calculateCleanupTotalMb,
  calculateEffectiveMouseSensitivity,
  calculateOptimizationSummary,
  computeAffinityMask,
  computePollingRateMetrics,
  formatLogsAsTxt,
} from './sapekas';

test('calculateOptimizationSummary counts active tweaks and reboot requirement accurately', () => {
  const empty = calculateOptimizationSummary(SAPEKAS_TWEAKS, new Set());
  assert.equal(empty.appliedCount, 0);
  assert.equal(empty.totalCount, SAPEKAS_TWEAKS.length);
  assert.equal(empty.requiresReboot, false);

  const subset = calculateOptimizationSummary(
    SAPEKAS_TWEAKS,
    new Set(['power-high-perf', 'gpu-hags'])
  );
  assert.equal(subset.appliedCount, 2);
  assert.equal(subset.requiresReboot, true);
  assert.equal(subset.byGroup['energia-kernel'].applied, 1);
  assert.equal(subset.byGroup['gpu-jogos'].applied, 1);
});

test('calculateCleanupTotalMb sums selected targets', () => {
  assert.equal(calculateCleanupTotalMb([]), 0);
  assert.equal(calculateCleanupTotalMb(['clean-user-temp', 'clean-dns']), 344);
});

test('calculateEffectiveMouseSensitivity averages distinct X and Y axes honestly', () => {
  const equalAxes = calculateEffectiveMouseSensitivity(1.0, 1.0);
  assert.equal(equalAxes.effective, 1);
  assert.equal(equalAxes.isAveraged, false);
  assert.equal(equalAxes.windowsPointerLevel, 10);

  const splitAxes = calculateEffectiveMouseSensitivity(1.4, 1.2);
  assert.equal(splitAxes.effective, 1.3);
  assert.equal(splitAxes.isAveraged, true);
  assert.equal(splitAxes.windowsPointerLevel, 13);
});

test('computeAffinityMask builds accurate bitmask for selected CPU cores', () => {
  assert.equal(computeAffinityMask([0, 2, 4]), 21);
  assert.equal(computeAffinityMask([]), 0);
});

test('buildWindowsExecutableScript compiles .bat and .ps1 with UAC, restore point, tweaks, and DNS', () => {
  const bat = buildWindowsExecutableScript({
    appliedTweakIds: ['power-high-perf', 'mouse-1to1', 'net-tcp-stack'],
    dnsId: 'cloudflare',
    cleanupIds: ['clean-user-temp'],
    format: 'bat',
    includeRestorePoint: true,
  });

  assert.match(bat, /@echo off/);
  assert.match(bat, /net session >nul 2>&1/);
  assert.match(bat, /Checkpoint-Computer/);
  assert.match(bat, /powercfg \/setactive SCHEME_MIN/);
  assert.match(bat, /MouseSpeed/);
  assert.match(bat, /1\.1\.1\.1/);
  assert.match(bat, /%TEMP%/);

  const ps1 = buildWindowsExecutableScript({
    appliedTweakIds: ['gpu-hags'],
    dnsId: 'dhcp',
    format: 'ps1',
    includeRestorePoint: false,
  });
  assert.match(ps1, /HwSchMode/);
  assert.doesNotMatch(ps1, /Checkpoint-Computer/);
});

test('buildRestoreAllScript, buildSystemRepairScript, and buildAutoGpuScript emit valid Windows scripts', () => {
  const restore = buildRestoreAllScript(['power-high-perf', 'kernel-zero-input-lag']);
  assert.match(restore, /SCHEME_BALANCED/);
  assert.match(restore, /bcdedit \/deletevalue useplatformtick/);
  assert.match(restore, /netsh winsock reset/);

  const repair = buildSystemRepairScript();
  assert.match(repair, /sfc \/scannow/);
  assert.match(repair, /DISM \/Online \/Cleanup-Image \/RestoreHealth/);

  const autoGpu = buildAutoGpuScript();
  assert.match(autoGpu, /PowerMizerEnable/);
  assert.match(autoGpu, /EnableUlps/);
});

test('all default game and tier profiles reference valid tweak IDs', () => {
  const validIds = new Set(SAPEKAS_TWEAKS.map((t) => t.id));
  for (const profile of DEFAULT_GAME_PROFILES) {
    assert.ok(profile.tweakIds.length > 0);
    for (const id of profile.tweakIds) {
      assert.ok(validIds.has(id), `Profile ${profile.id} references invalid tweak ${id}`);
    }
  }
});

test('formatLogsAsTxt formats audit entries cleanly', () => {
  const txt = formatLogsAsTxt([
    {
      id: '1',
      timestamp: '10:00:00',
      category: 'Otimização',
      action: 'Plano de Energia aplicado',
      status: 'ok',
    },
  ]);
  assert.match(txt, /\[10:00:00\] \[OK\] \[Otimização\] Plano de Energia aplicado/);
});

test('buildRamRegistryTweaks calculates exact SvcHostSplitThresholdInKB hex value', () => {
  const reg16 = buildRamRegistryTweaks(16);
  // 16 GB = 16 * 1024 * 1024 KB = 16777216 = 0x01000000
  assert.match(reg16, /Windows Registry Editor Version 5\.00/);
  assert.match(reg16, /"SvcHostSplitThresholdInKB"=dword:01000000/);

  const reg8 = buildRamRegistryTweaks(8);
  // 8 GB = 0x00800000
  assert.match(reg8, /"SvcHostSplitThresholdInKB"=dword:00800000/);
});

test('buildDesktopAppLauncherBat creates standalone Edge/Chrome --app launcher', () => {
  const launcher = buildDesktopAppLauncherBat('https://sapekas.app');
  assert.match(launcher, /msedge\.exe" --app="%APP_URL%"/);
  assert.match(launcher, /chrome\.exe" --app="%APP_URL%"/);
  assert.match(launcher, /APP_URL=https:\/\/sapekas\.app/);
});

test('computePollingRateMetrics computes Hz and average interval accurately', () => {
  assert.deepEqual(computePollingRateMetrics([0]), {
    hz: 0,
    avgIntervalMs: 0,
    samples: 1,
  });
  // 1 ms intervals => 1000 Hz
  const res1000 = computePollingRateMetrics([0, 1, 2, 3, 4, 5]);
  assert.equal(res1000.hz, 1000);
  assert.equal(res1000.avgIntervalMs, 1);
  assert.equal(res1000.samples, 6);

  // 8 ms intervals => 125 Hz
  const res125 = computePollingRateMetrics([10, 18, 26, 34]);
  assert.equal(res125.hz, 125);
  assert.equal(res125.avgIntervalMs, 8);
});
