import type {
  OptimizationPreset,
  SafetyLevel,
  TweakCategory,
  TweakModule,
} from '../types/optimizer';

export const CATEGORY_LABELS: Record<TweakCategory, string> = {
  'energia-cpu': 'Energia e CPU',
  'memoria-disco': 'Memória e Disco',
  'rede-latencia': 'Rede e Latência',
  'gpu-entrada': 'GPU e Entrada',
  privacidade: 'Privacidade',
};

export const SAFETY_LABELS: Record<SafetyLevel, string> = {
  seguro: 'Seguro',
  avancado: 'Avançado',
  agressivo: 'Agressivo',
};

export const BUILTIN_TWEAKS: TweakModule[] = [
  {
    id: 'cpu-high-perf',
    title: 'Plano de Energia Alto Desempenho',
    summary:
      'Ativa o perfil nativo de alto desempenho do Windows para manter os núcleos responsivos sob carga.',
    category: 'energia-cpu',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'powercfg /setactive SCHEME_MIN',
    applyPs: 'powercfg /setactive SCHEME_MIN',
    revertCmd: 'powercfg /setactive SCHEME_BALANCED',
    impact: {
      latency: 14,
      graphics: 8,
      memory: 4,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'cpu-disable-throttling',
    title: 'Desativar Estrangulamento de Energia',
    summary:
      'Desliga o Power Throttling para evitar redução artificial de clock em tarefas interativas.',
    category: 'energia-cpu',
    safety: 'avancado',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" /v PowerThrottlingOff /t REG_DWORD /d 1 /f',
    applyPs:
      'New-Item -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Force | Out-Null; Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" -Name "PowerThrottlingOff" -Value 1 -Type DWord',
    revertCmd:
      'reg delete "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling" /v PowerThrottlingOff /f',
    regPatch:
      '[HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Power\\PowerThrottling]\n"PowerThrottlingOff"=dword:00000001',
    impact: {
      latency: 16,
      graphics: 10,
      memory: 2,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'cpu-foreground-priority',
    title: 'Prioridade para Aplicativo em Foco',
    summary:
      'Ajusta o escalonador do sistema para favorecer a janela ativa com quantum curto e menor jitter.',
    category: 'energia-cpu',
    safety: 'avancado',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" /v Win32PrioritySeparation /t REG_DWORD /d 38 /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" -Name "Win32PrioritySeparation" -Value 38 -Type DWord',
    revertCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl" /v Win32PrioritySeparation /t REG_DWORD /d 2 /f',
    regPatch:
      '[HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\PriorityControl]\n"Win32PrioritySeparation"=dword:00000026',
    impact: {
      latency: 18,
      graphics: 12,
      memory: 2,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'cpu-disable-hibernation',
    title: 'Desativar Hibernação e Liberar SSD',
    summary:
      'Remove o arquivo hiberfil.sys para recuperar vários gigabytes no disco principal (ideal para desktops).',
    category: 'energia-cpu',
    safety: 'avancado',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'powercfg /hibernate off',
    applyPs: 'powercfg /hibernate off',
    revertCmd: 'powercfg /hibernate on',
    impact: {
      latency: 4,
      graphics: 0,
      memory: 18,
      privacy: 0,
      ramMb: 320,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'mem-clean-temp',
    title: 'Limpeza de Temporários do Usuário',
    summary:
      'Remove arquivos residuais acumulados na pasta temporária sem afetar documentos pessoais.',
    category: 'memoria-disco',
    safety: 'seguro',
    reversible: false,
    requiresReboot: false,
    requiresAdmin: false,
    applyCmd: 'del /q /f /s "%TEMP%\\*" 2>nul',
    applyPs:
      'Get-ChildItem -Path $env:TEMP -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue',
    revertCmd: 'echo Arquivos temporarios removidos nao precisam de reversao.',
    impact: {
      latency: 3,
      graphics: 0,
      memory: 16,
      privacy: 4,
      ramMb: 240,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'mem-ssd-trim',
    title: 'Verificação TRIM e Saúde do Volume C:',
    summary:
      'Executa o comando nativo de otimização de blocos livres (TRIM) no SSD principal.',
    category: 'memoria-disco',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'defrag C: /L /O',
    applyPs: 'Optimize-Volume -DriveLetter C -ReTrim -Verbose',
    revertCmd: 'echo Operacao TRIM nao altera configuracoes permanentes.',
    impact: {
      latency: 6,
      graphics: 2,
      memory: 20,
      privacy: 0,
      ramMb: 120,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'mem-disable-last-access',
    title: 'Reduzir Escritas NTFS (LastAccess)',
    summary:
      'Evita gravação de carimbo de data a cada leitura de arquivo, reduzindo desgaste e latência de disco.',
    category: 'memoria-disco',
    safety: 'seguro',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd: 'fsutil behavior set disablelastaccess 1',
    applyPs: 'fsutil behavior set disablelastaccess 1',
    revertCmd: 'fsutil behavior set disablelastaccess 0',
    impact: {
      latency: 8,
      graphics: 2,
      memory: 16,
      privacy: 2,
      ramMb: 80,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'mem-sysmain-manual',
    title: 'Pausar Pré-carregamento SysMain',
    summary:
      'Muda o serviço SysMain para inicialização manual, reduzindo uso contínuo de RAM e I/O em SSDs NVMe.',
    category: 'memoria-disco',
    safety: 'avancado',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'sc stop "SysMain" & sc config "SysMain" start= demand',
    applyPs:
      'Stop-Service -Name "SysMain" -Force -ErrorAction SilentlyContinue; Set-Service -Name "SysMain" -StartupType Manual',
    revertCmd: 'sc config "SysMain" start= auto & sc start "SysMain"',
    impact: {
      latency: 7,
      graphics: 4,
      memory: 20,
      privacy: 2,
      ramMb: 420,
      servicesTrimmed: 1,
    },
  },
  {
    id: 'net-flush-dns',
    title: 'Limpar Cache DNS e Renovar Pilha',
    summary:
      'Zera registros DNS obsoletos para acelerar resolução de endereços e eliminar falhas intermitentes.',
    category: 'rede-latencia',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'ipconfig /flushdns',
    applyPs: 'Clear-DnsClientCache',
    revertCmd: 'echo O cache DNS e reconstruido automaticamente pelo sistema.',
    impact: {
      latency: 10,
      graphics: 0,
      memory: 4,
      privacy: 4,
      ramMb: 30,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'net-tcp-autotuning',
    title: 'Calibrar Pilha TCP (RSS e ECN)',
    summary:
      'Ativa Receive-Side Scaling para distribuir pacotes de rede entre núcleos da CPU com menor latência.',
    category: 'rede-latencia',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd:
      'netsh int tcp set global rss=enabled & netsh int tcp set global autotuninglevel=normal',
    applyPs:
      'Set-NetTCPSetting -SettingName InternetCustom -AutoTuningLevelLocal Normal -ErrorAction SilentlyContinue; netsh int tcp set global rss=enabled',
    revertCmd: 'netsh int tcp reset',
    impact: {
      latency: 15,
      graphics: 0,
      memory: 2,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'net-throttling-off',
    title: 'Remover Limite de Taxa Multimídia',
    summary:
      'Remove o teto padrão de pacotes de rede aplicado durante reprodução de áudio e vídeo.',
    category: 'rede-latencia',
    safety: 'avancado',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v NetworkThrottlingIndex /t REG_DWORD /d 4294967295 /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" -Name "NetworkThrottlingIndex" -Value 0xFFFFFFFF -Type DWord',
    revertCmd:
      'reg add "HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile" /v NetworkThrottlingIndex /t REG_DWORD /d 10 /f',
    regPatch:
      '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Multimedia\\SystemProfile]\n"NetworkThrottlingIndex"=dword:ffffffff',
    impact: {
      latency: 18,
      graphics: 4,
      memory: 0,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'net-qos-zero',
    title: 'Liberar Reserva de Banda QoS',
    summary:
      'Define o limite de reserva de largura de banda do agendador de pacotes para zero por cento.',
    category: 'rede-latencia',
    safety: 'avancado',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd:
      'reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" /v NonBestEffortLimit /t REG_DWORD /d 0 /f',
    applyPs:
      'New-Item -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" -Force | Out-Null; Set-ItemProperty -Path "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" -Name "NonBestEffortLimit" -Value 0 -Type DWord',
    revertCmd:
      'reg delete "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched" /v NonBestEffortLimit /f',
    regPatch:
      '[HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\Psched]\n"NonBestEffortLimit"=dword:00000000',
    impact: {
      latency: 12,
      graphics: 0,
      memory: 0,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'gpu-game-mode',
    title: 'Ativar Modo Jogo Nativo',
    summary:
      'Garante que o Windows suspenda tarefas de manutenção e notificações durante sessões em tela cheia.',
    category: 'gpu-entrada',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\Software\\Microsoft\\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 1 /f',
    applyPs:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\GameBar" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\GameBar" -Name "AutoGameModeEnabled" -Value 1 -Type DWord',
    revertCmd:
      'reg add "HKCU\\Software\\Microsoft\\GameBar" /v AutoGameModeEnabled /t REG_DWORD /d 0 /f',
    regPatch:
      '[HKEY_CURRENT_USER\\Software\\Microsoft\\GameBar]\n"AutoGameModeEnabled"=dword:00000001',
    impact: {
      latency: 8,
      graphics: 14,
      memory: 4,
      privacy: 0,
      ramMb: 60,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'gpu-disable-gamedvr',
    title: 'Desativar Captura GameDVR em Segundo Plano',
    summary:
      'Encerra a gravação contínua de clipes em buffer, liberando ciclos de codificação da placa de vídeo.',
    category: 'gpu-entrada',
    safety: 'seguro',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\System\\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 0 /f',
    applyPs:
      'Set-ItemProperty -Path "HKCU:\\System\\GameConfigStore" -Name "GameDVR_Enabled" -Value 0 -Type DWord',
    revertCmd:
      'reg add "HKCU\\System\\GameConfigStore" /v GameDVR_Enabled /t REG_DWORD /d 1 /f',
    regPatch:
      '[HKEY_CURRENT_USER\\System\\GameConfigStore]\n"GameDVR_Enabled"=dword:00000000',
    impact: {
      latency: 12,
      graphics: 20,
      memory: 10,
      privacy: 4,
      ramMb: 280,
      servicesTrimmed: 1,
    },
  },
  {
    id: 'gpu-hw-scheduling',
    title: 'Agendamento de GPU Acelerado por Hardware',
    summary:
      'Permite que a própria placa de vídeo gerencie a fila de memória de vídeo com menor latência.',
    category: 'gpu-entrada',
    safety: 'avancado',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: true,
    applyCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 2 /f',
    applyPs:
      'Set-ItemProperty -Path "HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" -Name "HwSchMode" -Value 2 -Type DWord',
    revertCmd:
      'reg add "HKLM\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 1 /f',
    regPatch:
      '[HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers]\n"HwSchMode"=dword:00000002',
    impact: {
      latency: 14,
      graphics: 22,
      memory: 4,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'gpu-mouse-raw',
    title: 'Desativar Aceleração de Ponteiro do Mouse',
    summary:
      'Remove a curva de aceleração do Windows para resposta linear 1:1 de movimento do mouse.',
    category: 'gpu-entrada',
    safety: 'seguro',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d "0" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold1 /t REG_SZ /d "0" /f',
    applyPs:
      'Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseSpeed" -Value "0"; Set-ItemProperty -Path "HKCU:\\Control Panel\\Mouse" -Name "MouseThreshold1" -Value "0"',
    revertCmd:
      'reg add "HKCU\\Control Panel\\Mouse" /v MouseSpeed /t REG_SZ /d "1" /f & reg add "HKCU\\Control Panel\\Mouse" /v MouseThreshold1 /t REG_SZ /d "6" /f',
    regPatch:
      '[HKEY_CURRENT_USER\\Control Panel\\Mouse]\n"MouseSpeed"="0"\n"MouseThreshold1"="0"',
    impact: {
      latency: 14,
      graphics: 10,
      memory: 0,
      privacy: 0,
      ramMb: 0,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'priv-diagtrack-manual',
    title: 'Pausar Serviço de Telemetria (DiagTrack)',
    summary:
      'Interrompe a coleta contínua de telemetria de experiência do usuário em segundo plano.',
    category: 'privacidade',
    safety: 'avancado',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: true,
    applyCmd: 'sc stop "DiagTrack" & sc config "DiagTrack" start= disabled',
    applyPs:
      'Stop-Service -Name "DiagTrack" -Force -ErrorAction SilentlyContinue; Set-Service -Name "DiagTrack" -StartupType Disabled',
    revertCmd: 'sc config "DiagTrack" start= auto & sc start "DiagTrack"',
    impact: {
      latency: 6,
      graphics: 2,
      memory: 10,
      privacy: 25,
      ramMb: 190,
      servicesTrimmed: 1,
    },
  },
  {
    id: 'priv-advertising-id',
    title: 'Desativar ID de Publicidade do Sistema',
    summary:
      'Impede que aplicativos usem o identificador de anúncios local para rastreamento de perfil.',
    category: 'privacidade',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" /v Enabled /t REG_DWORD /d 0 /f',
    applyPs:
      'New-Item -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" -Force | Out-Null; Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" -Name "Enabled" -Value 0 -Type DWord',
    revertCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo" /v Enabled /t REG_DWORD /d 1 /f',
    regPatch:
      '[HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\AdvertisingInfo]\n"Enabled"=dword:00000000',
    impact: {
      latency: 2,
      graphics: 0,
      memory: 2,
      privacy: 22,
      ramMb: 40,
      servicesTrimmed: 0,
    },
  },
  {
    id: 'priv-bg-apps',
    title: 'Bloquear Aplicativos Universais em Segundo Plano',
    summary:
      'Impede que apps UWP pouco utilizados consumam RAM e ciclos de CPU enquanto minimizados.',
    category: 'privacidade',
    safety: 'agressivo',
    reversible: true,
    requiresReboot: true,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" /v GlobalUserDisabled /t REG_DWORD /d 1 /f',
    applyPs:
      'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" -Name "GlobalUserDisabled" -Value 1 -Type DWord',
    revertCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications" /v GlobalUserDisabled /t REG_DWORD /d 0 /f',
    regPatch:
      '[HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\BackgroundAccessApplications]\n"GlobalUserDisabled"=dword:00000001',
    impact: {
      latency: 10,
      graphics: 8,
      memory: 22,
      privacy: 24,
      ramMb: 540,
      servicesTrimmed: 4,
    },
  },
  {
    id: 'priv-visual-fx-perf',
    title: 'Modo Visual Ágil (Reduzir Transparências)',
    summary:
      'Desativa efeitos de transparência da área de trabalho para aliviar a composição da GPU integrada.',
    category: 'privacidade',
    safety: 'seguro',
    reversible: true,
    requiresReboot: false,
    requiresAdmin: false,
    applyCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" /v EnableTransparency /t REG_DWORD /d 0 /f',
    applyPs:
      'Set-ItemProperty -Path "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" -Name "EnableTransparency" -Value 0 -Type DWord',
    revertCmd:
      'reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize" /v EnableTransparency /t REG_DWORD /d 1 /f',
    regPatch:
      '[HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize]\n"EnableTransparency"=dword:00000000',
    impact: {
      latency: 4,
      graphics: 12,
      memory: 8,
      privacy: 4,
      ramMb: 110,
      servicesTrimmed: 0,
    },
  },
];

export const PRESETS: OptimizationPreset[] = [
  {
    id: 'limpeza-segura',
    name: 'Limpeza Segura',
    audience: 'Uso diário sem risco',
    description:
      'Apenas ajustes de baixo risco e totalmente reversíveis para melhorar fluidez, cache DNS e saúde do SSD.',
    tweakIds: [
      'cpu-high-perf',
      'mem-clean-temp',
      'mem-ssd-trim',
      'mem-disable-last-access',
      'net-flush-dns',
      'net-tcp-autotuning',
      'gpu-game-mode',
      'priv-advertising-id',
    ],
    recommendedFor: 'Notebooks e computadores de trabalho',
  },
  {
    id: 'competitivo-fps',
    name: 'Competitivo FPS',
    audience: 'Latência mínima e frame-time estável',
    description:
      'Foco total em resposta de entrada, prioridade de janela ativa, remoção de estrangulamento e redução de jitter de rede.',
    tweakIds: [
      'cpu-high-perf',
      'cpu-disable-throttling',
      'cpu-foreground-priority',
      'mem-clean-temp',
      'mem-ssd-trim',
      'net-flush-dns',
      'net-tcp-autotuning',
      'net-throttling-off',
      'net-qos-zero',
      'gpu-game-mode',
      'gpu-disable-gamedvr',
      'gpu-hw-scheduling',
      'gpu-mouse-raw',
      'priv-visual-fx-perf',
    ],
    recommendedFor: 'Desktops gamers com GPU dedicada',
  },
  {
    id: 'estudio-produtividade',
    name: 'Estúdio e Trabalho',
    audience: 'Estabilidade e privacidade silenciosa',
    description:
      'Equilibra responsividade de disco e rede com redução de telemetria sem desligar recursos essenciais do sistema.',
    tweakIds: [
      'cpu-high-perf',
      'cpu-foreground-priority',
      'mem-clean-temp',
      'mem-ssd-trim',
      'mem-disable-last-access',
      'net-flush-dns',
      'net-tcp-autotuning',
      'priv-diagtrack-manual',
      'priv-advertising-id',
      'priv-visual-fx-perf',
    ],
    recommendedFor: 'Edição, programação e multitarefa intensa',
  },
  {
    id: 'modo-extremo',
    name: 'Calibração Completa',
    audience: 'Máximo enxugamento de sistema',
    description:
      'Seleciona todos os módulos de CPU, memória, rede, GPU e privacidade, incluindo limpeza de hibernação e apps em segundo plano.',
    tweakIds: BUILTIN_TWEAKS.map((t) => t.id),
    recommendedFor: 'Usuários avançados com ponto de restauração ativo',
  },
];
