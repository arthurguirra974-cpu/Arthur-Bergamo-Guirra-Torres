import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILTIN_TWEAKS, PRESETS } from '../data/tweaks';
import {
  calculateImpactMetrics,
  filterTweaks,
  formatGpuRenderer,
  generateExecutableScript,
  getScriptFilename,
  recommendPresetFromHardware,
  validateCustomTweak,
} from './optimizer';

test('formatGpuRenderer normalizes SwiftShader and ANGLE renderer strings', () => {
  assert.equal(
    formatGpuRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'),
    'Software WebGL (SwiftShader)'
  );
  assert.equal(
    formatGpuRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)'),
    'NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0'
  );
});

test('calculateImpactMetrics returns zero scores and Baixo risk when nothing is selected', () => {
  const metrics = calculateImpactMetrics(BUILTIN_TWEAKS, []);
  assert.equal(metrics.selectedCount, 0);
  assert.equal(metrics.overallGainPct, 0);
  assert.equal(metrics.estimatedRamMb, 0);
  assert.equal(metrics.riskLevel, 'Baixo');
  assert.equal(metrics.requiresReboot, false);
});

test('calculateImpactMetrics computes accurate scores and Alto risk when aggressive tweak is active', () => {
  const allIds = BUILTIN_TWEAKS.map((t) => t.id);
  const metrics = calculateImpactMetrics(BUILTIN_TWEAKS, allIds);
  assert.equal(metrics.selectedCount, BUILTIN_TWEAKS.length);
  assert.equal(metrics.latencyScore, 100);
  assert.equal(metrics.graphicsScore, 100);
  assert.equal(metrics.memoryScore, 100);
  assert.equal(metrics.privacyScore, 100);
  assert.equal(metrics.overallGainPct, 100);
  assert.equal(metrics.riskLevel, 'Alto');
  assert.equal(metrics.requiresReboot, true);
  assert.ok(metrics.estimatedRamMb > 1000);
});

test('filterTweaks filters by category, safety, and case-insensitive search', () => {
  const netSafe = filterTweaks(BUILTIN_TWEAKS, {
    category: 'rede-latencia',
    safety: 'seguro',
    search: 'dns',
  });
  assert.equal(netSafe.length, 1);
  assert.equal(netSafe[0].id, 'net-flush-dns');

  const selectedSet = new Set(['cpu-high-perf', 'gpu-game-mode']);
  const onlySelected = filterTweaks(BUILTIN_TWEAKS, {
    category: 'todos',
    safety: 'todos',
    search: '',
    onlySelected: true,
    selectedIds: selectedSet,
  });
  assert.equal(onlySelected.length, 2);
});

test('generateExecutableScript outputs valid .bat with UAC elevation, restore point, and selected commands only', () => {
  const chosen = BUILTIN_TWEAKS.filter((t) =>
    ['cpu-high-perf', 'net-flush-dns'].includes(t.id)
  );
  const script = generateExecutableScript(chosen, 'bat', {
    includeRestorePoint: true,
    requireAdminElevation: true,
    pauseAtEnd: true,
    profileName: 'Teste Rápido',
  });

  assert.match(script, /@echo off/);
  assert.match(script, /net session >nul 2>&1/);
  assert.match(script, /Checkpoint-Computer/);
  assert.match(script, /powercfg \/setactive SCHEME_MIN/);
  assert.match(script, /ipconfig \/flushdns/);
  assert.doesNotMatch(script, /GameDVR_Enabled/);
  assert.match(script, /\[0\/2\]/);
  assert.match(script, /\[2\/2\]/);
});

test('generateExecutableScript omits Checkpoint-Computer when restore point is disabled and supports .ps1, .reg, and revert-bat', () => {
  const chosen = BUILTIN_TWEAKS.filter((t) =>
    ['gpu-disable-gamedvr', 'cpu-high-perf'].includes(t.id)
  );

  const ps1 = generateExecutableScript(chosen, 'ps1', {
    includeRestorePoint: false,
    requireAdminElevation: true,
    pauseAtEnd: false,
    profileName: 'FPS',
  });
  assert.doesNotMatch(ps1, /Checkpoint-Computer/);
  assert.match(ps1, /GameDVR_Enabled/);
  assert.match(ps1, /WindowsBuiltInRole\]::Administrator/);

  const reg = generateExecutableScript(chosen, 'reg', {
    includeRestorePoint: false,
    requireAdminElevation: false,
    pauseAtEnd: false,
    profileName: 'FPS',
  });
  assert.match(reg, /Windows Registry Editor Version 5\.00/);
  assert.match(reg, /"GameDVR_Enabled"=dword:00000000/);

  const revert = generateExecutableScript(chosen, 'revert-bat', {
    includeRestorePoint: false,
    requireAdminElevation: true,
    pauseAtEnd: true,
    profileName: 'FPS',
  });
  assert.match(revert, /powercfg \/setactive SCHEME_BALANCED/);
  assert.match(revert, /GameDVR_Enabled \/t REG_DWORD \/d 1/);
});

test('getScriptFilename normalizes Portuguese accents into clean filenames', () => {
  assert.equal(
    getScriptFilename('bat', 'Estúdio e Produção'),
    'kinetik-otimizar-estudio-e-producao.bat'
  );
  assert.equal(
    getScriptFilename('revert-bat', 'Competitivo FPS'),
    'kinetik-reverter-competitivo-fps.bat'
  );
});

test('validateCustomTweak catches missing fields and accepts valid custom module', () => {
  const invalid = validateCustomTweak({
    title: 'ab',
    summary: 'curto',
    category: 'energia-cpu',
    safety: 'seguro',
    applyCmd: '',
    revertCmd: '',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.title);
  assert.ok(invalid.errors.summary);
  assert.ok(invalid.errors.applyCmd);

  const valid = validateCustomTweak({
    title: 'Limpar Cache de Shaders',
    summary: 'Remove shaders compilados antigos da pasta temporaria local.',
    category: 'gpu-entrada',
    safety: 'seguro',
    applyCmd: 'del /q /f "%LOCALAPPDATA%\\D3DSCache\\*"',
    revertCmd: 'echo Shaders serao recompilados automaticamente.',
  });
  assert.equal(valid.valid, true);
});

test('all preset tweakIds exist in BUILTIN_TWEAKS and hardware recommendation maps cleanly', () => {
  const validIds = new Set(BUILTIN_TWEAKS.map((t) => t.id));
  for (const preset of PRESETS) {
    assert.ok(preset.tweakIds.length > 0);
    for (const id of preset.tweakIds) {
      assert.ok(validIds.has(id), `Preset ${preset.id} references missing tweak ${id}`);
    }
  }

  assert.equal(
    recommendPresetFromHardware(12, 32, 'NVIDIA GeForce RTX 4070').presetId,
    'competitivo-fps'
  );
  assert.equal(
    recommendPresetFromHardware(4, 8, 'Intel UHD Graphics').presetId,
    'limpeza-segura'
  );
});
