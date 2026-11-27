import type {
  CustomTweakDraft,
  HardwareProfile,
  ImpactMetrics,
  SafetyLevel,
  ScriptFormat,
  ScriptOptions,
  TweakCategory,
  TweakModule,
} from '../types/optimizer';

export function calculateImpactMetrics(
  allTweaks: TweakModule[],
  selectedIds: string[]
): ImpactMetrics {
  const selectedSet = new Set(selectedIds);
  const selected = allTweaks.filter((t) => selectedSet.has(t.id));

  const maxTotals = allTweaks.reduce(
    (acc, t) => ({
      latency: acc.latency + t.impact.latency,
      graphics: acc.graphics + t.impact.graphics,
      memory: acc.memory + t.impact.memory,
      privacy: acc.privacy + t.impact.privacy,
    }),
    { latency: 0, graphics: 0, memory: 0, privacy: 0 }
  );

  const selectedTotals = selected.reduce(
    (acc, t) => ({
      latency: acc.latency + t.impact.latency,
      graphics: acc.graphics + t.impact.graphics,
      memory: acc.memory + t.impact.memory,
      privacy: acc.privacy + t.impact.privacy,
      ramMb: acc.ramMb + t.impact.ramMb,
      servicesTrimmed: acc.servicesTrimmed + t.impact.servicesTrimmed,
    }),
    { latency: 0, graphics: 0, memory: 0, privacy: 0, ramMb: 0, servicesTrimmed: 0 }
  );

  const toPct = (val: number, max: number) =>
    max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0;

  const latencyScore = toPct(selectedTotals.latency, maxTotals.latency);
  const graphicsScore = toPct(selectedTotals.graphics, maxTotals.graphics);
  const memoryScore = toPct(selectedTotals.memory, maxTotals.memory);
  const privacyScore = toPct(selectedTotals.privacy, maxTotals.privacy);

  const overallGainPct = Math.round(
    (latencyScore + graphicsScore + memoryScore + privacyScore) / 4
  );

  const safetyBreakdown: Record<SafetyLevel, number> = {
    seguro: 0,
    avancado: 0,
    agressivo: 0,
  };

  let requiresReboot = false;
  for (const tweak of selected) {
    safetyBreakdown[tweak.safety] += 1;
    if (tweak.requiresReboot) {
      requiresReboot = true;
    }
  }

  let riskLevel: 'Baixo' | 'Moderado' | 'Alto' = 'Baixo';
  if (safetyBreakdown.agressivo > 0) {
    riskLevel = 'Alto';
  } else if (safetyBreakdown.avancado >= 3) {
    riskLevel = 'Moderado';
  }

  return {
    selectedCount: selected.length,
    totalCount: allTweaks.length,
    latencyScore,
    graphicsScore,
    memoryScore,
    privacyScore,
    overallGainPct,
    estimatedRamMb: selectedTotals.ramMb,
    servicesTrimmed: selectedTotals.servicesTrimmed,
    requiresReboot,
    riskLevel,
    safetyBreakdown,
  };
}

export function filterTweaks(
  tweaks: TweakModule[],
  options: {
    category: TweakCategory | 'todos';
    safety: SafetyLevel | 'todos';
    search: string;
    onlySelected?: boolean;
    selectedIds?: Set<string>;
  }
): TweakModule[] {
  const query = options.search.trim().toLowerCase();

  return tweaks.filter((tweak) => {
    if (options.category !== 'todos' && tweak.category !== options.category) {
      return false;
    }
    if (options.safety !== 'todos' && tweak.safety !== options.safety) {
      return false;
    }
    if (options.onlySelected && options.selectedIds && !options.selectedIds.has(tweak.id)) {
      return false;
    }
    if (query.length > 0) {
      const haystack =
        `${tweak.title} ${tweak.summary} ${tweak.applyCmd} ${tweak.applyPs}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });
}

function sanitizeLabel(input: string): string {
  return input.replace(/[\r\n<>|&^"%]/g, ' ').trim();
}

export function generateExecutableScript(
  selectedTweaks: TweakModule[],
  format: ScriptFormat,
  options: ScriptOptions
): string {
  if (format === 'revert-bat') {
    return generateRevertScript(selectedTweaks, options);
  }

  if (format === 'reg') {
    return generateRegistryScript(selectedTweaks, options);
  }

  if (format === 'ps1') {
    return generatePowerShellScript(selectedTweaks, options);
  }

  return generateBatchScript(selectedTweaks, options);
}

function generateBatchScript(
  selectedTweaks: TweakModule[],
  options: ScriptOptions
): string {
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    `title Kinetik - ${sanitizeLabel(options.profileName || 'Perfil Personalizado')}`,
    'setlocal EnableDelayedExpansion',
    '',
  ];

  if (options.requireAdminElevation) {
    lines.push(
      'net session >nul 2>&1',
      'if %errorLevel% neq 0 (',
      '    echo Solicitando privilegios de Administrador...',
      '    powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
      '    exit /b',
      ')',
      ''
    );
  }

  lines.push(
    'echo ============================================================',
    `echo  Kinetik Otimizador - Perfil: ${sanitizeLabel(options.profileName || 'Personalizado')}`,
    `echo  Modulos selecionados: ${selectedTweaks.length}`,
    'echo ============================================================',
    'echo.'
  );

  if (selectedTweaks.length === 0) {
    lines.push(
      'echo Nenhum modulo selecionado para execucao.',
      options.pauseAtEnd ? 'pause' : 'exit /b 0'
    );
    return lines.join('\r\n');
  }

  if (options.includeRestorePoint) {
    lines.push(
      'echo [0/%TOTAL%] Criando Ponto de Restauracao do Sistema...',
      'powershell -NoProfile -Command "Checkpoint-Computer -Description \'Kinetik Pre-Otimizacao\' -RestorePointType MODIFY_SETTINGS" 2>nul',
      'echo.'
    );
  }

  const total = selectedTweaks.length;
  selectedTweaks.forEach((tweak, index) => {
    const step = index + 1;
    lines.push(
      `echo [${step}/${total}] ${sanitizeLabel(tweak.title)}`,
      tweak.applyCmd,
      'echo.'
    );
  });

  lines.push(
    'echo ============================================================',
    'echo  Otimizacao concluida com sucesso.',
    selectedTweaks.some((t) => t.requiresReboot)
      ? 'echo  Recomendacao: reinicie o computador para efetivar todos os ajustes.'
      : 'echo  Todos os ajustes selecionados entraram em vigor imediatamente.',
    'echo ============================================================'
  );

  if (options.pauseAtEnd) {
    lines.push('pause');
  }

  return lines.join('\r\n').replace('%TOTAL%', String(total));
}

function generatePowerShellScript(
  selectedTweaks: TweakModule[],
  options: ScriptOptions
): string {
  const lines: string[] = [
    '# Kinetik - Script Executavel PowerShell',
    `# Perfil: ${sanitizeLabel(options.profileName || 'Personalizado')}`,
    `# Modulos: ${selectedTweaks.length}`,
    '',
    '$ErrorActionPreference = "Continue"',
    '',
  ];

  if (options.requireAdminElevation) {
    lines.push(
      '$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
      'if (-not $isAdmin) {',
      '    Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs',
      '    exit',
      '}',
      ''
    );
  }

  if (selectedTweaks.length === 0) {
    lines.push('Write-Host "Nenhum modulo selecionado." -ForegroundColor Yellow');
    return lines.join('\n');
  }

  if (options.includeRestorePoint) {
    lines.push(
      'Write-Host "[0/' +
        selectedTweaks.length +
        '] Criando ponto de restauracao..." -ForegroundColor Cyan',
      'Checkpoint-Computer -Description "Kinetik Pre-Otimizacao" -RestorePointType MODIFY_SETTINGS -ErrorAction SilentlyContinue',
      ''
    );
  }

  selectedTweaks.forEach((tweak, index) => {
    const step = index + 1;
    lines.push(
      `Write-Host "[${step}/${selectedTweaks.length}] ${sanitizeLabel(tweak.title)}" -ForegroundColor White`,
      tweak.applyPs || tweak.applyCmd,
      ''
    );
  });

  lines.push(
    'Write-Host "Concluido: todos os modulos selecionados foram aplicados." -ForegroundColor Green'
  );

  if (options.pauseAtEnd) {
    lines.push('Read-Host "Pressione Enter para fechar"');
  }

  return lines.join('\n');
}

function generateRegistryScript(
  selectedTweaks: TweakModule[],
  options: ScriptOptions
): string {
  const regModules = selectedTweaks.filter((t) => Boolean(t.regPatch));
  const lines: string[] = [
    'Windows Registry Editor Version 5.00',
    `; Kinetik - Pacote de Registro (${sanitizeLabel(options.profileName || 'Personalizado')})`,
    '',
  ];

  if (regModules.length === 0) {
    lines.push(
      '; Nenhum dos modulos selecionados usa chaves de registro (.reg).',
      '; Utilize o formato .bat ou .ps1 para executar comandos de servicos e energia.'
    );
    return lines.join('\r\n');
  }

  for (const tweak of regModules) {
    lines.push(`; ${sanitizeLabel(tweak.title)}`, tweak.regPatch!, '');
  }

  return lines.join('\r\n');
}

export function generateRevertScript(
  selectedTweaks: TweakModule[],
  options: ScriptOptions
): string {
  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    `title Kinetik Reversao - ${sanitizeLabel(options.profileName || 'Personalizado')}`,
    '',
  ];

  if (options.requireAdminElevation) {
    lines.push(
      'net session >nul 2>&1',
      'if %errorLevel% neq 0 (',
      '    powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
      '    exit /b',
      ')',
      ''
    );
  }

  lines.push(
    'echo ============================================================',
    'echo  Kinetik - Script de Reversao para Padroes do Windows',
    'echo ============================================================',
    'echo.'
  );

  if (selectedTweaks.length === 0) {
    lines.push('echo Nenhum modulo selecionado para reverter.');
    if (options.pauseAtEnd) {
      lines.push('pause');
    }
    return lines.join('\r\n');
  }

  selectedTweaks.forEach((tweak, index) => {
    lines.push(
      `echo [${index + 1}/${selectedTweaks.length}] Revertendo: ${sanitizeLabel(tweak.title)}`,
      tweak.revertCmd,
      'echo.'
    );
  });

  lines.push(
    'echo Reversao finalizada. Reinicie o computador se algum ajuste exigir reinicializacao.'
  );
  if (options.pauseAtEnd) {
    lines.push('pause');
  }

  return lines.join('\r\n');
}

export function getScriptFilename(format: ScriptFormat, profileName: string): string {
  const slug = profileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'personalizado';

  switch (format) {
    case 'bat':
      return `kinetik-otimizar-${slug}.bat`;
    case 'ps1':
      return `kinetik-otimizar-${slug}.ps1`;
    case 'reg':
      return `kinetik-registro-${slug}.reg`;
    case 'revert-bat':
      return `kinetik-reverter-${slug}.bat`;
  }
}

export function triggerFileDownload(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function validateCustomTweak(draft: CustomTweakDraft): {
  valid: boolean;
  errors: Partial<Record<keyof CustomTweakDraft, string>>;
} {
  const errors: Partial<Record<keyof CustomTweakDraft, string>> = {};

  if (draft.title.trim().length < 4) {
    errors.title = 'Informe um nome com pelo menos 4 caracteres.';
  }
  if (draft.summary.trim().length < 8) {
    errors.summary = 'Descreva brevemente o efeito deste ajuste (minimo 8 caracteres).';
  }
  if (draft.applyCmd.trim().length < 3) {
    errors.applyCmd = 'Informe o comando executavel (CMD ou PowerShell).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function recommendPresetFromHardware(
  cores: number | null,
  memoryGb: number | null,
  gpuRenderer: string
): { presetId: string; reason: string } {
  const gpuLower = gpuRenderer.toLowerCase();
  const hasDedicatedGpu =
    gpuLower.includes('nvidia') ||
    gpuLower.includes('geforce') ||
    gpuLower.includes('rtx') ||
    gpuLower.includes('radeon rx');

  if (hasDedicatedGpu && (cores ?? 0) >= 6) {
    return {
      presetId: 'competitivo-fps',
      reason: 'GPU dedicada e CPU multi-core detectadas — perfil Competitivo FPS recomendado.',
    };
  }

  if ((memoryGb ?? 8) <= 8) {
    return {
      presetId: 'limpeza-segura',
      reason: 'Memória moderada detectada — perfil Limpeza Segura prioriza folga de RAM sem risco.',
    };
  }

  return {
    presetId: 'estudio-produtividade',
    reason: 'Estação equilibrada detectada — perfil Estúdio e Trabalho recomendado.',
  };
}

export function formatGpuRenderer(raw: string): string {
  const cleaned = raw.replace(/^ANGLE \((.*)\)$/, '$1').trim();
  if (/swiftshader/i.test(cleaned)) {
    return 'Software WebGL (SwiftShader)';
  }
  const parts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const model = parts[1].replace(/\s*\(0x[0-9a-f]+\)/gi, '').trim();
    return model || cleaned;
  }
  return cleaned;
}

export async function detectHardwareProfile(): Promise<HardwareProfile> {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const cores = nav && typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null;
  const navWithMem = nav as (Navigator & { deviceMemory?: number }) | null;
  const memoryGb =
    navWithMem && typeof navWithMem.deviceMemory === 'number' ? navWithMem.deviceMemory : null;

  const platform =
    nav && nav.platform ? nav.platform : 'Sistema Desktop';

  const screenRes =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width} × ${window.screen.height}`
      : '1920 × 1080';

  let gpuRenderer = 'Renderizador padrão do navegador';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (gl && 'getExtension' in gl) {
      const webgl = gl as WebGLRenderingContext;
      const debugInfo = webgl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        const renderer = webgl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        if (typeof renderer === 'string' && renderer.trim().length > 0) {
          gpuRenderer = formatGpuRenderer(renderer);
        }
      }
    }
  } catch {
    // WebGL unavailable in headless/restricted context
  }

  let storageQuotaGb: number | null = null;
  try {
    if (nav && nav.storage && typeof nav.storage.estimate === 'function') {
      const est = await nav.storage.estimate();
      if (typeof est.quota === 'number' && est.quota > 0) {
        storageQuotaGb = Math.round((est.quota / 1024 ** 3) * 10) / 10;
      }
    }
  } catch {
    // Storage API unavailable
  }

  const rec = recommendPresetFromHardware(cores, memoryGb, gpuRenderer);

  return {
    cores,
    memoryGb,
    platform,
    gpuRenderer,
    screenRes,
    storageQuotaGb,
    recommendedPresetId: rec.presetId,
    recommendationReason: rec.reason,
  };
}
