import { CLEANUP_TARGETS, DNS_PRESETS, SAPEKAS_TWEAKS } from '../data/sapekasData';
import type {
  AuditLogEntry,
  DnsPreset,
  FiveMConfig,
  SapekasTweak,
  TweakGroup,
} from '../types/sapekas';

export interface OptimizationSummary {
  appliedCount: number;
  totalCount: number;
  requiresReboot: boolean;
  byGroup: Record<TweakGroup, { applied: number; total: number }>;
}

export function calculateOptimizationSummary(
  tweaks: SapekasTweak[],
  appliedIds: Set<string>
): OptimizationSummary {
  const byGroup: Record<TweakGroup, { applied: number; total: number }> = {
    'energia-kernel': { applied: 0, total: 0 },
    'gpu-jogos': { applied: 0, total: 0 },
    'memoria-disco': { applied: 0, total: 0 },
    entrada: { applied: 0, total: 0 },
    rede: { applied: 0, total: 0 },
    'sistema-servicos': { applied: 0, total: 0 },
  };

  let appliedCount = 0;
  let requiresReboot = false;

  for (const tweak of tweaks) {
    byGroup[tweak.group].total += 1;
    if (appliedIds.has(tweak.id)) {
      appliedCount += 1;
      byGroup[tweak.group].applied += 1;
      if (tweak.requiresReboot) {
        requiresReboot = true;
      }
    }
  }

  return {
    appliedCount,
    totalCount: tweaks.length,
    requiresReboot,
    byGroup,
  };
}

export function calculateCleanupTotalMb(selectedIds: string[]): number {
  const set = new Set(selectedIds);
  return CLEANUP_TARGETS.filter((c) => set.has(c.id)).reduce(
    (sum, item) => sum + item.estimatedMb,
    0
  );
}

export function calculateEffectiveMouseSensitivity(
  sensX: number,
  sensY: number
): { effective: number; isAveraged: boolean; windowsPointerLevel: number } {
  const effective = Math.round(((sensX + sensY) / 2) * 100) / 100;
  const isAveraged = Math.abs(sensX - sensY) > 0.001;
  // Maps roughly 0.2..3.0 into Windows 1..20 MouseSensitivity scale (10 = 1.0 neutral)
  const windowsPointerLevel = Math.max(1, Math.min(20, Math.round(effective * 10)));
  return { effective, isAveraged, windowsPointerLevel };
}

export function computeAffinityMask(cores: number[]): number {
  return cores.reduce((mask, coreIndex) => {
    if (coreIndex >= 0 && coreIndex < 31) {
      return mask | (1 << coreIndex);
    }
    return mask;
  }, 0);
}

export function buildWindowsExecutableScript(params: {
  appliedTweakIds: string[];
  dnsId: DnsPreset['id'];
  cleanupIds?: string[];
  fivem?: FiveMConfig;
  format: 'bat' | 'ps1';
  includeRestorePoint: boolean;
}): string {
  const selectedTweaks = SAPEKAS_TWEAKS.filter((t) =>
    params.appliedTweakIds.includes(t.id)
  );
  const dns = DNS_PRESETS.find((d) => d.id === params.dnsId);
  const cleanups = CLEANUP_TARGETS.filter((c) =>
    (params.cleanupIds ?? []).includes(c.id)
  );

  if (params.format === 'ps1') {
    const lines: string[] = [
      '# Sapekas Optimizer - Script Executavel PowerShell',
      '# Execute como Administrador no Windows 10/11',
      '$ErrorActionPreference = "Continue"',
      '$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
      'if (-not $isAdmin) {',
      '  Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs',
      '  exit',
      '}',
      'Write-Host "=== Sapekas Optimizer ===" -ForegroundColor Red',
      '',
    ];

    if (params.includeRestorePoint) {
      lines.push(
        'Write-Host "[Backup] Criando ponto de restauracao..." -ForegroundColor Yellow',
        'Checkpoint-Computer -Description "Sapekas Optimizer Pre-Apply" -RestorePointType MODIFY_SETTINGS -ErrorAction SilentlyContinue',
        ''
      );
    }

    selectedTweaks.forEach((t, i) => {
      lines.push(
        `Write-Host "[${i + 1}/${selectedTweaks.length}] ${t.title}" -ForegroundColor White`,
        t.applyPs,
        ''
      );
    });

    if (dns && dns.id !== 'dhcp') {
      lines.push(
        `Write-Host "[Rede] Aplicando DNS ${dns.name} (${dns.primary})..." -ForegroundColor Cyan`,
        dns.applyCmd,
        ''
      );
    }

    if (cleanups.length > 0) {
      lines.push('Write-Host "[Limpeza] Executando limpeza selecionada..." -ForegroundColor Cyan');
      cleanups.forEach((c) => lines.push(c.ps));
      lines.push('');
    }

    lines.push(
      'Write-Host "Sapekas Optimizer finalizado! Reinicie o PC se algum ajuste exigir reinicializacao." -ForegroundColor Green',
      'Read-Host "Pressione Enter para sair"'
    );
    return lines.join('\n');
  }

  const lines: string[] = [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer - Executavel Windows',
    'color 0C',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (',
    '  echo Solicitando privilegios de Administrador (UAC)...',
    '  powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs"',
    '  exit /b',
    ')',
    'echo ======================================================',
    `echo   SAPEKAS OPTIMIZER - ${selectedTweaks.length} OTIMIZACOES ATIVAS`,
    'echo ======================================================',
    'echo.',
  ];

  if (params.includeRestorePoint) {
    lines.push(
      'echo [Backup] Criando ponto de restauracao do Windows...',
      'powershell -NoProfile -Command "Checkpoint-Computer -Description \'Sapekas Optimizer\' -RestorePointType MODIFY_SETTINGS" 2>nul',
      'echo.'
    );
  }

  selectedTweaks.forEach((t, i) => {
    lines.push(`echo [${i + 1}/${selectedTweaks.length}] ${t.title}`, t.applyCmd, 'echo.');
  });

  if (dns && dns.id !== 'dhcp') {
    lines.push(`echo [Rede] Aplicando DNS ${dns.name} (${dns.primary})`, dns.applyCmd, 'echo.');
  }

  if (cleanups.length > 0) {
    lines.push('echo [Limpeza] Limpando caches selecionados...');
    cleanups.forEach((c) => lines.push(c.cmd));
    lines.push('echo.');
  }

  if (params.fivem) {
    const prioCode =
      params.fivem.priority === 'Alta'
        ? 128
        : params.fivem.priority === 'Acima do Normal'
        ? 32768
        : 32;
    const mask = computeAffinityMask(params.fivem.affinityCores);
    lines.push(
      `echo [FiveM] Prioridade ${params.fivem.priority} (se aberto)`,
      `wmic process where name="FiveM.exe" CALL setpriority ${prioCode} >nul 2>&1`
    );
    if (mask > 0) {
      lines.push(`wmic process where name="FiveM.exe" CALL setaffinity ${mask} >nul 2>&1`);
    }
    lines.push('echo.');
  }

  lines.push(
    'echo ======================================================',
    'echo   Otimizacao concluida. Reinicie o PC para aplicar tudo.',
    'echo ======================================================',
    'pause'
  );
  return lines.join('\r\n');
}

export function buildRestoreAllScript(appliedTweakIds: string[]): string {
  const activeTweaks = SAPEKAS_TWEAKS.filter((t) =>
    appliedTweakIds.includes(t.id)
  );
  const lines: string[] = [
    '# Sapekas Optimizer - Script de Reversao Completa (Internet + Servicos + Tweaks)',
    '$ErrorActionPreference = "Continue"',
    '$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)',
    'if (-not $isAdmin) {',
    '  Start-Process powershell.exe -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs',
    '  exit',
    '}',
    'Write-Host "=== Sapekas Optimizer: Restaurando padroes do Windows ===" -ForegroundColor Cyan',
    '',
  ];

  activeTweaks.forEach((t, i) => {
    lines.push(`Write-Host "[${i + 1}/${activeTweaks.length}] Revertendo ${t.title}"`, t.restorePs);
  });

  lines.push(
    '',
    'Write-Host "[Rede] Restaurando TCP/IP, DNS DHCP e servicos de rede..." -ForegroundColor Yellow',
    'netsh int tcp set global autotuninglevel=normal | Out-Null',
    'netsh int tcp set global rss=enabled | Out-Null',
    'netsh winsock reset | Out-Null',
    'Get-NetAdapter | Where-Object Status -eq Up | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }',
    '@("SharedAccess","RasMan","wuauserv","bits","PcaSvc","DPS") | ForEach-Object { Set-Service $_ -StartupType Manual -ErrorAction SilentlyContinue }',
    'Write-Host "Reversao concluida! Reinicie o computador." -ForegroundColor Green',
    'Read-Host "Pressione Enter para fechar"'
  );
  return lines.join('\n');
}

export function buildSystemRepairScript(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer - Reparo SFC e DISM',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs" & exit /b)',
    'echo [1/3] Verificando integridade de arquivos do Windows (SFC)...',
    'sfc /scannow',
    'echo [2/3] Reparando imagem do sistema (DISM)...',
    'DISM /Online /Cleanup-Image /RestoreHealth',
    'echo [3/3] Garantindo servicos essenciais ativos...',
    'for %%s in (PcaSvc PlugPlay DPS wuauserv bits) do (sc config %%s start= auto >nul 2>&1 & net start %%s >nul 2>&1)',
    'echo Reparo concluido!',
    'pause',
  ].join('\r\n');
}

export function buildAutoGpuScript(): string {
  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer - Auto GPU Config (NVIDIA / AMD)',
    'net session >nul 2>&1',
    'if %errorLevel% neq 0 (powershell -NoProfile -Command "Start-Process -FilePath \'%~f0\' -Verb RunAs" & exit /b)',
    'wmic path win32_VideoController get name | findstr /I "NVIDIA" >nul',
    'if %errorlevel%==0 goto NVIDIA',
    'wmic path win32_VideoController get name | findstr /I "AMD Radeon" >nul',
    'if %errorlevel%==0 goto AMD',
    'echo GPU dedicada NVIDIA/AMD nao detectada automaticamente. Aplicando ajustes globais.',
    'goto GLOBAL',
    ':NVIDIA',
    'echo NVIDIA detectada - Aplicando PowerMizer e Shader Cache...',
    'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\nvlddmkm" /v PowerMizerEnable /t REG_DWORD /d 1 /f',
    'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\nvlddmkm" /v PowerMizerLevel /t REG_DWORD /d 1 /f',
    'reg add "HKLM\\SOFTWARE\\NVIDIA Corporation\\Global\\NVTweak" /v ShaderCache /t REG_DWORD /d 1 /f',
    'goto GLOBAL',
    ':AMD',
    'echo AMD Radeon detectada - Desativando ULPS e ativando Shader Cache...',
    'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\amdkmdag" /v EnableUlps /t REG_DWORD /d 0 /f',
    'reg add "HKCU\\Software\\AMD\\DVR" /v AntiLagEnabled /t REG_DWORD /d 1 /f',
    'goto GLOBAL',
    ':GLOBAL',
    'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 2 /f',
    'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" /v "GPU Priority" /t REG_DWORD /d 8 /f',
    'echo Configuracao GPU concluida! Reinicie o PC.',
    'pause',
  ].join('\r\n');
}

export function formatLogsAsTxt(logs: AuditLogEntry[]): string {
  const header = `Sapekas Optimizer — Exportacao de Logs (${new Date().toLocaleString('pt-BR')})\n${'='.repeat(64)}\n`;
  if (logs.length === 0) {
    return `${header}Nenhum evento registrado.\n`;
  }
  const body = logs
    .map(
      (entry) =>
        `[${entry.timestamp}] [${entry.status.toUpperCase()}] [${entry.category}] ${entry.action}`
    )
    .join('\n');
  return `${header}${body}\n`;
}

export type RamPresetGb = 4 | 6 | 8 | 12 | 16 | 32;

export const RAM_PRESETS_GB: readonly RamPresetGb[] = [4, 6, 8, 12, 16, 32];

export function buildRamRegistryTweaks(ramGb: RamPresetGb): string {
  const kbValue = ramGb * 1024 * 1024;
  const hexDword = kbValue.toString(16).padStart(8, '0');
  return [
    'Windows Registry Editor Version 5.00',
    '',
    `; Sapekas Optimizer - Otimizacao SvcHostSplitThresholdInKB para ${ramGb} GB de RAM`,
    '; Agrupa servicos do Windows conforme a memoria instalada para reduzir processos svchost.exe.',
    '[HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control]',
    `"SvcHostSplitThresholdInKB"=dword:${hexDword}`,
    '',
    '[HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management]',
    '"DisablePagingExecutive"=dword:00000001',
    '"LargeSystemCache"=dword:00000000',
    '',
  ].join('\r\n');
}

export function buildDesktopAppLauncherBat(appUrl: string): string {
  const safeUrl = (appUrl || 'http://localhost:3000').replace(/["\r\n]/g, '');
  return [
    '@echo off',
    'chcp 65001 >nul',
    'title Sapekas Optimizer — App Desktop',
    `set "APP_URL=${safeUrl}"`,
    'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%"',
    '  exit /b',
    ')',
    'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
    '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app="%APP_URL%"',
    '  exit /b',
    ')',
    'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
    '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app="%APP_URL%"',
    '  exit /b',
    ')',
    'start "" "%APP_URL%"',
    '',
  ].join('\r\n');
}

export function computePollingRateMetrics(timestampsMs: number[]): {
  hz: number;
  avgIntervalMs: number;
  samples: number;
} {
  if (timestampsMs.length < 2) {
    return { hz: 0, avgIntervalMs: 0, samples: timestampsMs.length };
  }
  const deltas: number[] = [];
  for (let i = 1; i < timestampsMs.length; i += 1) {
    const dt = timestampsMs[i] - timestampsMs[i - 1];
    if (dt > 0.05 && dt < 200) {
      deltas.push(dt);
    }
  }
  if (deltas.length === 0) {
    return { hz: 0, avgIntervalMs: 0, samples: timestampsMs.length };
  }
  const avgIntervalMs =
    deltas.reduce((sum, val) => sum + val, 0) / deltas.length;
  const hz = Math.round(1000 / avgIntervalMs);
  return {
    hz,
    avgIntervalMs: Math.round(avgIntervalMs * 100) / 100,
    samples: timestampsMs.length,
  };
}

export function downloadTextFile(
  content: string,
  filename: string,
  mime = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
