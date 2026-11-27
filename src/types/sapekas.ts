export type SapekasView =
  | 'dashboard'
  | 'limpeza'
  | 'otimizacao'
  | 'memoria'
  | 'mira'
  | 'display'
  | 'mouse'
  | 'rede'
  | 'recursos'
  | 'fivem'
  | 'benchmark'
  | 'perfis'
  | 'configuracoes'
  | 'conta';

export interface DisplayColorSettings {
  monitor: string;
  saturation: number;
  gamma: number;
  brightness: number;
  contrast: number;
  temperature: number;
  resolution: string;
  refreshHz: number;
}

export interface DisplayColorProfile {
  id: string;
  name: string;
  settings: DisplayColorSettings;
}

export type TweakGroup =
  | 'energia-kernel'
  | 'gpu-jogos'
  | 'memoria-disco'
  | 'entrada'
  | 'rede'
  | 'sistema-servicos';

export type TweakTier = 'basico' | 'medio' | 'avancado';

export type TweakApplyState = 'idle' | 'pending' | 'applied' | 'error';

export interface SapekasTweak {
  id: string;
  title: string;
  description: string;
  group: TweakGroup;
  tier: TweakTier;
  requiresReboot: boolean;
  warningNote?: string;
  applyCmd: string;
  applyPs: string;
  restoreCmd: string;
  restorePs: string;
  competitiveMode?: boolean;
  fivemBoost?: boolean;
}

export interface CleanupTarget {
  id: string;
  title: string;
  detail: string;
  estimatedMb: number;
  safe: boolean;
  cmd: string;
  ps: string;
}

export interface DnsPreset {
  id: 'cloudflare' | 'google' | 'quad9' | 'dhcp';
  name: string;
  primary: string;
  secondary: string;
  description: string;
  applyCmd: string;
}

export interface MouseProfile {
  id: string;
  name: string;
  dpi: number;
  sensX: number;
  sensY: number;
  rawInput1to1: boolean;
}

export interface GameProfile {
  id: string;
  name: string;
  category: 'jogo' | 'nivel' | 'usuario';
  summary: string;
  tweakIds: string[];
  dnsId?: DnsPreset['id'];
  isCustom?: boolean;
}

export interface BackupSnapshot {
  id: string;
  createdAt: string;
  reason: string;
  appliedTweakIds: string[];
  dnsId: DnsPreset['id'];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category: string;
  action: string;
  status: 'ok' | 'aviso' | 'erro';
}

export interface ExternalToolConfig {
  id: string;
  name: string;
  description: string;
  exePath: string;
  running: boolean;
}

export interface TelemetryPoint {
  timeLabel: string;
  cpuPct: number;
  ramPct: number;
  diskPct: number;
  tempC: number;
  pingMs: number;
}

export interface FiveMConfig {
  installPath: string;
  priority: 'Normal' | 'Acima do Normal' | 'Alta';
  affinityCores: number[];
  processRunning: boolean;
  cacheMb: number;
}
