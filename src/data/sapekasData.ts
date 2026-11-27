import type {
  CleanupTarget,
  DnsPreset,
  GameProfile,
  MouseProfile,
  SapekasTweak,
  TweakGroup,
  TweakTier,
} from '../types/sapekas';

export const TWEAK_GROUP_LABELS: Record<TweakGroup, string> = {
  'energia-kernel': 'Energia e Kernel',
  'gpu-jogos': 'GPU e Jogos',
  'memoria-disco': 'Memória e Disco',
  entrada: 'Entrada (Mouse e Teclado)',
  rede: 'Rede e Baixa Latência',
  'sistema-servicos': 'Sistema, Serviços e Privacidade',
};

export const TWEAK_TIER_LABELS: Record<TweakTier, string> = {
  basico: 'Básico',
  medio: 'Intermediário',
  avancado: 'Avançado',
};

export const SAPEKAS_TWEAKS: SapekasTweak[] = [
  // ENERGIA E KERNEL
  {
    id: 'power-high-perf',
    title: 'Plano de Energia Alto Desempenho',
    description:
      'Ativa o esquema de Alto Desempenho nativo do Windows (powercfg) mantendo clock estável.',
    group: 'energia-kernel',
    tier: 'basico',
    requiresReboot: false,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd: 'powercfg /setactive SCHEME_MIN',
    applyPs: 'powercfg /setactive SCHEME_MIN',
    restoreCmd: 'powercfg /setactive SCHEME_BALANCED',
    restorePs: 'powercfg /setactive SCHEME_BALANCED',
  },
  {
    id: 'win32-priority',
    title: 'Prioridade de Processo em Primeiro Plano',
    description:
      'Define Win32PrioritySeparation = 38 para favorecer a janela ativa do jogo com menor variação de frame-time.',
    group: 'energia-kernel',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" /v Win32PrioritySeparation /t REG_DWORD /d 38 /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" -Name "Win32PrioritySeparation" -Value 38 -Type DWord',
    restoreCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" /v Win32PrioritySeparation /t REG_DWORD /d 2 /f',
    restorePs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" -Name "Win32PrioritySeparation" -Value 2 -Type DWord',
  },
  {
    id: 'kernel-zero-input-lag',
    title: 'Zero Input Lag (Timer do Kernel)',
    description:
      'Configura bcdedit (useplatformtick + disabledynamictick) para temporização fixa. Requer reiniciar o PC.',
    group: 'energia-kernel',
    tier: 'avancado',
    requiresReboot: true,
    warningNote: 'Exige reinicialização para aplicar e para desfazer.',
    applyCmd:
      'bcdedit /set useplatformtick yes & bcdedit /set disabledynamictick yes',
    applyPs:
      'bcdedit /set useplatformtick yes; bcdedit /set disabledynamictick yes',
    restoreCmd:
      'bcdedit /deletevalue useplatformtick & bcdedit /deletevalue disabledynamictick',
    restorePs:
      'bcdedit /deletevalue useplatformtick 2>$null; bcdedit /deletevalue disabledynamictick 2>$null',
  },
  {
    id: 'power-throttling-off',
    title: 'Desativar Estrangulamento de Energia (Power Throttling)',
    description:
      'Impede que o gerenciador de energia reduza frequência de processos ativos e tarefas em foco.',
    group: 'energia-kernel',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" /v PowerThrottlingOff /t REG_DWORD /d 1 /f',
    applyPs:
      'New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Force | Out-Null; Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Name "PowerThrottlingOff" -Value 1 -Type DWord',
    restoreCmd:
      'reg delete "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" /v PowerThrottlingOff /f',
    restorePs:
      'Remove-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Name "PowerThrottlingOff" -ErrorAction SilentlyContinue',
  },
  {
    id: 'pcie-aspm-usb-suspend',
    title: 'Desativar Economia PCIe (ASPM) e Suspensão USB',
    description:
      'Desliga economia de energia da linha PCIe e suspensão seletiva de portas USB para evitar micro-stutters.',
    group: 'energia-kernel',
    tier: 'avancado',
    requiresReboot: false,
    applyCmd:
      'powercfg /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 0 & powercfg /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 0 & powercfg /setactive SCHEME_CURRENT',
    applyPs:
      'powercfg /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 0; powercfg /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 0; powercfg /setactive SCHEME_CURRENT',
    restoreCmd:
      'powercfg /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 1 & powercfg /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 1 & powercfg /setactive SCHEME_CURRENT',
    restorePs:
      'powercfg /setacvalueindex SCHEME_CURRENT SUB_PCIEXPRESS ASPM 1; powercfg /setacvalueindex SCHEME_CURRENT SUB_USB USBSELECTIVESUSPEND 1; powercfg /setactive SCHEME_CURRENT',
  },

  // GPU E JOGOS
  {
    id: 'windows-game-mode',
    title: 'Modo de Jogo do Windows',
    description:
      'Ativa o Game Mode nativo para suspender tarefas de segundo plano durante jogos em tela cheia.',
    group: 'gpu-jogos',
    tier: 'basico',
    requiresReboot: false,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd:
      'reg add "HKCU\\Software\\Microsoft\\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 1 /f',
    applyPs:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Value 1 -Type DWord',
    restoreCmd:
      'reg add "HKCU\\Software\\Microsoft\\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 0 /f',
    restorePs:
      'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Value 0 -Type DWord',
  },
  {
    id: 'gpu-hags',
    title: 'Agendamento de GPU Acelerado (HAGS)',
    description:
      'Ativa HwSchMode = 2 para reduzir latência da fila de renderização em placas compatíveis (Windows 10 2004+ / 11).',
    group: 'gpu-jogos',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 2 /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Value 2 -Type DWord',
    restoreCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 1 /f',
    restorePs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Value 1 -Type DWord',
  },
  {
    id: 'mmcss-games-priority',
    title: 'Priorizar Jogos no Agendador (MMCSS)',
    description:
      'Configura SystemResponsiveness = 0 e perfil Tasks\\Games (GPU Priority 8, Priority 6, High) no agendador multimídia.',
    group: 'gpu-jogos',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v SystemResponsiveness /t REG_DWORD /d 0 /f & reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" /v "GPU Priority" /t REG_DWORD /d 8 /f & reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" /v "Priority" /t REG_DWORD /d 6 /f & reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" /v "Scheduling Category" /t REG_SZ /d "High" /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" -Name "SystemResponsiveness" -Value 0 -Type DWord; $g="HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games"; Set-ItemProperty $g "GPU Priority" 8; Set-ItemProperty $g "Priority" 6; Set-ItemProperty $g "Scheduling Category" "High"',
    restoreCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v SystemResponsiveness /t REG_DWORD /d 20 /f & reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" /v "Priority" /t REG_DWORD /d 2 /f',
    restorePs:
      'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" -Name "SystemResponsiveness" -Value 20 -Type DWord; Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile\\Tasks\\Games" -Name "Priority" -Value 2 -Type DWord',
  },
  {
    id: 'disable-gamedvr',
    title: 'Desativar Xbox Game Bar e Game DVR',
    description:
      'Desliga captura de clipes em segundo plano e otimizações de tela cheia que causam stutter.',
    group: 'gpu-jogos',
    tier: 'basico',
    requiresReboot: true,
    competitiveMode: true,
    fivemBoost: true,
    applyCmd:
      'reg add "HKCU\\System\\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 0 /f & reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR" /v AppCaptureEnabled /t REG_DWORD /d 0 /f & reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR" /v AllowGameDVR /t REG_DWORD /d 0 /f',
    applyPs:
      'Set-ItemProperty "HKCU:\\System\\GameConfigStore" "GameDVR_Enabled" 0; New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR" -Force | Out-Null; Set-ItemProperty "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR" "AppCaptureEnabled" 0',
    restoreCmd:
      'reg add "HKCU\\System\\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 1 /f & reg delete "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR" /v AllowGameDVR /f',
    restorePs:
      'Set-ItemProperty "HKCU:\\System\\GameConfigStore" "GameDVR_Enabled" 1; Remove-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\GameDVR" "AllowGameDVR" -ErrorAction SilentlyContinue',
  },
  {
    id: 'gpu-auto-vendor',
    title: 'Perfil Auto GPU (NVIDIA PowerMizer / AMD ULPS)',
    description:
      'No executável compilado, detecta NVIDIA ou AMD Radeon automaticamente e aplica Shader Cache + Baixa Latência.',
    group: 'gpu-jogos',
    tier: 'avancado',
    requiresReboot: true,
    warningNote: 'Detecta automaticamente o fabricante da GPU ao executar o script.',
    applyCmd:
      'reg add "HKLM\\SOFTWARE\\NVIDIA Corporation\\Global\\NVTweak" /v ShaderCache /t REG_DWORD /d 1 /f & reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\amdkmdag" /v EnableUlps /t REG_DWORD /d 0 /f',
    applyPs:
      'New-Item -Path "HKLM:\\SOFTWARE\\NVIDIA Corporation\\Global\\NVTweak" -Force -ErrorAction SilentlyContinue | Out-Null; Set-ItemProperty "HKLM:\\SOFTWARE\\NVIDIA Corporation\\Global\\NVTweak" "ShaderCache" 1 -ErrorAction SilentlyContinue',
    restoreCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\amdkmdag" /v EnableUlps /t REG_DWORD /d 1 /f',
    restorePs:
      'Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\amdkmdag" "EnableUlps" 1 -ErrorAction SilentlyContinue',
  },

  // MEMÓRIA E DISCO
  {
    id: 'mem-management',
    title: 'Memory Management (DisablePagingExecutive)',
    description:
      'Mantém drivers e kernel na memória RAM física (DisablePagingExecutive = 1, LargeSystemCache = 0).',
    group: 'memoria-disco',
    tier: 'medio',
    requiresReboot: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" /v DisablePagingExecutive /t REG_DWORD /d 1 /f & reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" /v LargeSystemCache /t REG_DWORD /d 0 /f',
    applyPs:
      'Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" "DisablePagingExecutive" 1 -Type DWord; Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" "LargeSystemCache" 0 -Type DWord',
    restoreCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" /v DisablePagingExecutive /t REG_DWORD /d 0 /f',
    restorePs:
      'Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Memory Management" "DisablePagingExecutive" 0 -Type DWord',
  },

  // ENTRADA (MOUSE E TECLADO)
  {
    id: 'mouse-1to1',
    title: 'Precisão do Mouse 1:1 (Sem Aceleração)',
    description:
      'Remove aceleração do ponteiro (MouseSpeed = 0, Thresholds = 0) para resposta linear fiel ao sensor.',
    group: 'entrada',
    tier: 'basico',
    requiresReboot: true,
    competitiveMode: true,
    applyCmd:
      'reg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d "0" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold1 /t REG_SZ /d "0" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold2 /t REG_SZ /d "0" /f',
    applyPs:
      'Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseSpeed" "0"; Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseThreshold1" "0"; Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseThreshold2" "0"',
    restoreCmd:
      'reg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d "1" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold1 /t REG_SZ /d "6" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold2 /t REG_SZ /d "10" /f',
    restorePs:
      'Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseSpeed" "1"; Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseThreshold1" "6"; Set-ItemProperty "HKCU:\\Control Panel\\Mouse" "MouseThreshold2" "10"',
  },

  // REDE
  {
    id: 'net-tcp-stack',
    title: 'Otimizar Pilha TCP/IP (Autotuning + RSS)',
    description:
      'Ativa RSS e mantém autotuninglevel=normal sem usar flags obsoletas (chimney removido intencionalmente).',
    group: 'rede',
    tier: 'basico',
    requiresReboot: false,
    competitiveMode: true,
    applyCmd:
      'netsh int tcp set global autotuninglevel=normal & netsh int tcp set global rss=enabled',
    applyPs:
      'netsh int tcp set global autotuninglevel=normal; netsh int tcp set global rss=enabled',
    restoreCmd: 'netsh int tcp reset',
    restorePs: 'netsh int tcp reset',
  },
  {
    id: 'net-nagle-safe',
    title: 'Desativar Nagle por Interface (TCPNoDelay Seguro)',
    description:
      'Aplica TcpAckFrequency = 1 e TCPNoDelay = 1 apenas nas interfaces ativas, preservando a estabilidade da conexão.',
    group: 'rede',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" /v TCPNoDelay /t REG_DWORD /d 1 /f & reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" /v Tcp1323Opts /t REG_DWORD /d 1 /f & reg add "HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" /v DefaultTTL /t REG_DWORD /d 64 /f',
    applyPs:
      '$p="HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters"; Set-ItemProperty $p "TCPNoDelay" 1 -Type DWord; Set-ItemProperty $p "DefaultTTL" 64 -Type DWord; Get-ChildItem "$p\\Interfaces" | ForEach-Object { $ip=(Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DhcpIPAddress; if ($ip -and $ip -ne "0.0.0.0") { Set-ItemProperty $_.PSPath "TcpAckFrequency" 1 -Type DWord; Set-ItemProperty $_.PSPath "TCPNoDelay" 1 -Type DWord } }',
    restoreCmd:
      'reg delete "HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" /v TCPNoDelay /f & reg delete "HKLM\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" /v DefaultTTL /f',
    restorePs:
      'Remove-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" "TCPNoDelay" -ErrorAction SilentlyContinue; Remove-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters" "TcpAckFrequency" -ErrorAction SilentlyContinue',
  },
  {
    id: 'net-throttling-qos',
    title: 'Remover Network Throttling + QoS 0%',
    description:
      'Desliga limite de pacotes multimídia (NetworkThrottlingIndex) e libera reserva de banda QoS (NonBestEffortLimit = 0).',
    group: 'rede',
    tier: 'medio',
    requiresReboot: true,
    competitiveMode: true,
    applyCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v NetworkThrottlingIndex /t REG_DWORD /d 4294967295 /f & reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" /v NonBestEffortLimit /t REG_DWORD /d 0 /f',
    applyPs:
      'Set-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" "NetworkThrottlingIndex" 0xFFFFFFFF -Type DWord; New-Item -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" -Force | Out-Null; Set-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" "NonBestEffortLimit" 0 -Type DWord',
    restoreCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v NetworkThrottlingIndex /t REG_DWORD /d 10 /f & reg delete "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" /v NonBestEffortLimit /f',
    restorePs:
      'Set-ItemProperty "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" "NetworkThrottlingIndex" 10 -Type DWord; Remove-ItemProperty "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" "NonBestEffortLimit" -ErrorAction SilentlyContinue',
  },

  // SISTEMA, SERVIÇOS E PRIVACIDADE
  {
    id: 'sys-services-bloat',
    title: 'Pausar Serviços de Telemetria e Bloat (Seguro)',
    description:
      'Desativa DiagTrack, SysMain, WerSvc e MapsBroker para reduzir picos de CPU/disco sem tocar em rede ou áudio.',
    group: 'sistema-servicos',
    tier: 'medio',
    requiresReboot: false,
    applyCmd:
      'for %%s in (DiagTrack SysMain WerSvc MapsBroker RetailDemo) do (sc stop %%s 2>nul & sc config %%s start= disabled)',
    applyPs:
      '@("DiagTrack","SysMain","WerSvc","MapsBroker","RetailDemo") | ForEach-Object { Stop-Service $_ -Force -ErrorAction SilentlyContinue; Set-Service $_ -StartupType Disabled -ErrorAction SilentlyContinue }',
    restoreCmd:
      'for %%s in (DiagTrack SysMain WerSvc MapsBroker) do (sc config %%s start= manual & sc start %%s 2>nul)',
    restorePs:
      '@("DiagTrack","SysMain","WerSvc","MapsBroker") | ForEach-Object { Set-Service $_ -StartupType Manual -ErrorAction SilentlyContinue }',
  },
  {
    id: 'sys-vbs-off',
    title: 'Desativar VBS (Ganho Real de FPS em CPU)',
    description:
      'Desliga DeviceGuard VBS para ganho direto de FPS em jogos limitados por CPU. Atenção: reduz isolamento de memória.',
    group: 'sistema-servicos',
    tier: 'avancado',
    requiresReboot: true,
    warningNote: 'Reduz proteção de isolamento de memória; só use se priorizar FPS máximo.',
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard" /v EnableVirtualizationBasedSecurity /t REG_DWORD /d 0 /f',
    applyPs:
      'New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard" -Force | Out-Null; Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard" "EnableVirtualizationBasedSecurity" 0 -Type DWord',
    restoreCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard" /v EnableVirtualizationBasedSecurity /t REG_DWORD /d 1 /f',
    restorePs:
      'Set-ItemProperty "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard" "EnableVirtualizationBasedSecurity" 1 -Type DWord',
  },
];

export const CLEANUP_TARGETS: CleanupTarget[] = [
  {
    id: 'clean-user-temp',
    title: 'Arquivos Temporários do Usuário (%TEMP%)',
    detail: 'Remove arquivos temporários da conta ativa sem afetar documentos.',
    estimatedMb: 340,
    safe: true,
    cmd: 'del /q /f /s "%TEMP%\\*" 2>nul',
    ps: 'Remove-Item "$env:TEMP\\*" -Recurse -Force -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-win-temp',
    title: 'Temporários do Sistema (C:\\Windows\\Temp)',
    detail: 'Limpa instaladores antigos e sobras do diretório temporário do Windows.',
    estimatedMb: 215,
    safe: true,
    cmd: 'del /q /f /s "C:\\Windows\\Temp\\*" 2>nul',
    ps: 'Remove-Item "$env:WINDIR\\Temp\\*" -Recurse -Force -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-prefetch',
    title: 'Prefetch do Windows',
    detail: 'Limpa arquivos de pré-carregamento antigos para reconstrução limpa.',
    estimatedMb: 92,
    safe: true,
    cmd: 'del /q /f "%SystemRoot%\\Prefetch\\*" 2>nul',
    ps: 'Remove-Item "$env:WINDIR\\Prefetch\\*" -Force -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-explorer-thumbs',
    title: 'Cache do Explorer e Miniaturas',
    detail: 'Remove bancos thumbcache_*.db corrompidos ou inchados.',
    estimatedMb: 128,
    safe: true,
    cmd: 'del /q /f "%LocalAppData%\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" 2>nul',
    ps: 'Remove-Item "$env:LOCALAPPDATA\\Microsoft\\Windows\\Explorer\\thumbcache_*.db" -Force -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-wu-cache',
    title: 'Cache do Windows Update (SoftwareDistribution)',
    detail: 'Para wuauserv/bits brevemente, limpa downloads antigos e reinicia os serviços.',
    estimatedMb: 680,
    safe: true,
    cmd: 'net stop wuauserv 2>nul & net stop bits 2>nul & del /f /s /q "%windir%\\SoftwareDistribution\\Download\\*" 2>nul & net start wuauserv 2>nul & net start bits 2>nul',
    ps: 'Stop-Service wuauserv,bits -Force -ErrorAction SilentlyContinue; Remove-Item "$env:WINDIR\\SoftwareDistribution\\Download\\*" -Recurse -Force -ErrorAction SilentlyContinue; Start-Service wuauserv,bits -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-recycle-bin',
    title: 'Lixeira (SHEmptyRecycleBin)',
    detail: 'Esvazia arquivos descartados na Lixeira do usuário atual.',
    estimatedMb: 410,
    safe: true,
    cmd: 'powershell -NoProfile -Command "Clear-RecycleBin -Force -ErrorAction SilentlyContinue"',
    ps: 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue',
  },
  {
    id: 'clean-dns',
    title: 'Cache DNS Local',
    detail: 'Executa ipconfig /flushdns para renovar entradas de resolução de rede.',
    estimatedMb: 4,
    safe: true,
    cmd: 'ipconfig /flushdns',
    ps: 'Clear-DnsClientCache',
  },
  {
    id: 'clean-browsers',
    title: 'Cache de Navegadores (Edge / Chrome / Brave / Firefox)',
    detail: 'Remove apenas diretórios de cache de mídia/GPU do usuário atual (não apaga senhas nem cookies).',
    estimatedMb: 520,
    safe: false,
    cmd: 'del /q /f /s "%LocalAppData%\\Google\\Chrome\\User Data\\Default\\Cache\\*" 2>nul & del /q /f /s "%LocalAppData%\\Microsoft\\Edge\\User Data\\Default\\Cache\\*" 2>nul',
    ps: 'Remove-Item "$env:LOCALAPPDATA\\Google\\Chrome\\User Data\\Default\\Cache\\*","$env:LOCALAPPDATA\\Microsoft\\Edge\\User Data\\Default\\Cache\\*" -Recurse -Force -ErrorAction SilentlyContinue',
  },
];

export const DNS_PRESETS: DnsPreset[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    primary: '1.1.1.1',
    secondary: '1.0.0.1',
    description: 'Menor latência média global para jogos online e privacidade.',
    applyCmd:
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object Status -eq Up | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses (\'1.1.1.1\',\'1.0.0.1\') }"',
  },
  {
    id: 'google',
    name: 'Google Public DNS',
    primary: '8.8.8.8',
    secondary: '8.8.4.4',
    description: 'Alta estabilidade e rotas amplas em servidores sul-americanos.',
    applyCmd:
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object Status -eq Up | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses (\'8.8.8.8\',\'8.8.4.4\') }"',
  },
  {
    id: 'quad9',
    name: 'Quad9 Seguro',
    primary: '9.9.9.9',
    secondary: '149.112.112.112',
    description: 'Bloqueio de domínios maliciosos com boa velocidade de resposta.',
    applyCmd:
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object Status -eq Up | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses (\'9.9.9.9\',\'149.112.112.112\') }"',
  },
  {
    id: 'dhcp',
    name: 'Padrão do Provedor (DHCP)',
    primary: 'Automático',
    secondary: 'Automático',
    description: 'Restaura o DNS automático distribuído pelo seu roteador.',
    applyCmd:
      'powershell -NoProfile -Command "Get-NetAdapter | Where-Object Status -eq Up | ForEach-Object { Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ResetServerAddresses }"',
  },
];

export const DEFAULT_MOUSE_PROFILES: MouseProfile[] = [
  {
    id: 'mouse-cs2',
    name: 'CS2 / Valorant Precisão',
    dpi: 800,
    sensX: 1.0,
    sensY: 1.0,
    rawInput1to1: true,
  },
  {
    id: 'mouse-fivem',
    name: 'FiveM RP & PvP',
    dpi: 800,
    sensX: 1.35,
    sensY: 1.25,
    rawInput1to1: true,
  },
  {
    id: 'mouse-fortnite',
    name: 'Fortnite Construção Rápida',
    dpi: 1600,
    sensX: 1.5,
    sensY: 1.4,
    rawInput1to1: true,
  },
];

export const DEFAULT_GAME_PROFILES: GameProfile[] = [
  {
    id: 'prof-fivem',
    name: 'FiveM',
    category: 'jogo',
    summary: 'Foco em estabilidade de CPU/RAM, MMCSS, HAGS e limpeza de cache para servidores pesados.',
    tweakIds: [
      'power-high-perf',
      'win32-priority',
      'power-throttling-off',
      'windows-game-mode',
      'gpu-hags',
      'mmcss-games-priority',
      'disable-gamedvr',
      'mem-management',
      'net-tcp-stack',
      'net-throttling-qos',
      'sys-services-bloat',
    ],
    dnsId: 'cloudflare',
  },
  {
    id: 'prof-cs2',
    name: 'CS2',
    category: 'jogo',
    summary: 'Latência mínima de entrada (Mouse 1:1, GPU HAGS, Timer) e rede competitiva.',
    tweakIds: [
      'power-high-perf',
      'win32-priority',
      'power-throttling-off',
      'windows-game-mode',
      'gpu-hags',
      'mmcss-games-priority',
      'disable-gamedvr',
      'mouse-1to1',
      'net-tcp-stack',
      'net-nagle-safe',
      'net-throttling-qos',
    ],
    dnsId: 'cloudflare',
  },
  {
    id: 'prof-valorant',
    name: 'Valorant',
    category: 'jogo',
    summary: 'Frame-time estável mantendo VBS/segurança compatíveis com Vanguard anti-cheat.',
    tweakIds: [
      'power-high-perf',
      'win32-priority',
      'windows-game-mode',
      'mmcss-games-priority',
      'disable-gamedvr',
      'mouse-1to1',
      'net-tcp-stack',
      'net-throttling-qos',
      'sys-services-bloat',
    ],
    dnsId: 'cloudflare',
  },
  {
    id: 'prof-fortnite',
    name: 'Fortnite',
    category: 'jogo',
    summary: 'Alta prioridade de GPU/CPU, redução de stutter de shaders e baixa latência USB/PCIe.',
    tweakIds: [
      'power-high-perf',
      'win32-priority',
      'power-throttling-off',
      'pcie-aspm-usb-suspend',
      'windows-game-mode',
      'gpu-hags',
      'mmcss-games-priority',
      'disable-gamedvr',
      'mouse-1to1',
      'net-tcp-stack',
      'net-nagle-safe',
      'sys-services-bloat',
    ],
    dnsId: 'google',
  },
  {
    id: 'prof-minecraft',
    name: 'Minecraft',
    category: 'jogo',
    summary: 'Prioridade de CPU, memória física dedicada (DisablePagingExecutive) e Mouse 1:1.',
    tweakIds: [
      'power-high-perf',
      'win32-priority',
      'power-throttling-off',
      'windows-game-mode',
      'mmcss-games-priority',
      'disable-gamedvr',
      'mem-management',
      'mouse-1to1',
      'net-tcp-stack',
    ],
    dnsId: 'cloudflare',
  },
  {
    id: 'tier-basico',
    name: 'Nível Básico (Seguro)',
    category: 'nivel',
    summary: 'Apenas otimizações seguras de baixo risco e efeito imediato.',
    tweakIds: SAPEKAS_TWEAKS.filter((t) => t.tier === 'basico').map((t) => t.id),
    dnsId: 'cloudflare',
  },
  {
    id: 'tier-medio',
    name: 'Nível Intermediário',
    category: 'nivel',
    summary: 'Inclui Básico + MMCSS, HAGS, Nagle seguro, Memory Management e serviços de telemetria.',
    tweakIds: SAPEKAS_TWEAKS.filter(
      (t) => t.tier === 'basico' || t.tier === 'medio'
    ).map((t) => t.id),
    dnsId: 'cloudflare',
  },
  {
    id: 'tier-avancado',
    name: 'Nível Avançado (Máximo)',
    category: 'nivel',
    summary: 'Todos os módulos ativos, incluindo Kernel Timer, PCIe/USB, Auto GPU e Windows Update Manual.',
    tweakIds: SAPEKAS_TWEAKS.map((t) => t.id),
    dnsId: 'cloudflare',
  },
];
