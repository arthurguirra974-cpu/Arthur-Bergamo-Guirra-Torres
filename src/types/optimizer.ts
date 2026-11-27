export type TweakCategory =
  | 'energia-cpu'
  | 'memoria-disco'
  | 'rede-latencia'
  | 'gpu-entrada'
  | 'privacidade';

export type SafetyLevel = 'seguro' | 'avancado' | 'agressivo';

export type ScriptFormat = 'bat' | 'ps1' | 'reg' | 'revert-bat';

export type ActiveView = 'bancada' | 'modulos' | 'codigo' | 'perfis';

export interface TweakImpact {
  /** Estimated latency reduction score (0-25) */
  latency: number;
  /** Estimated GPU/frame stability score (0-25) */
  graphics: number;
  /** Estimated RAM/storage responsiveness score (0-25) */
  memory: number;
  /** Estimated background noise/telemetry reduction score (0-25) */
  privacy: number;
  /** Estimated RAM freed in MB */
  ramMb: number;
  /** Estimated background processes/services trimmed */
  servicesTrimmed: number;
}

export interface TweakModule {
  id: string;
  title: string;
  summary: string;
  category: TweakCategory;
  safety: SafetyLevel;
  reversible: boolean;
  requiresReboot: boolean;
  requiresAdmin: boolean;
  applyCmd: string;
  applyPs: string;
  revertCmd: string;
  regPatch?: string;
  impact: TweakImpact;
  isCustom?: boolean;
}

export interface OptimizationPreset {
  id: string;
  name: string;
  audience: string;
  description: string;
  tweakIds: string[];
  recommendedFor: string;
}

export interface SavedProfile {
  id: string;
  name: string;
  createdAt: string;
  tweakIds: string[];
  includeRestorePoint: boolean;
}

export interface ImpactMetrics {
  selectedCount: number;
  totalCount: number;
  latencyScore: number;
  graphicsScore: number;
  memoryScore: number;
  privacyScore: number;
  overallGainPct: number;
  estimatedRamMb: number;
  servicesTrimmed: number;
  requiresReboot: boolean;
  riskLevel: 'Baixo' | 'Moderado' | 'Alto';
  safetyBreakdown: Record<SafetyLevel, number>;
}

export interface ScriptOptions {
  includeRestorePoint: boolean;
  requireAdminElevation: boolean;
  pauseAtEnd: boolean;
  profileName: string;
}

export interface HardwareProfile {
  cores: number | null;
  memoryGb: number | null;
  platform: string;
  gpuRenderer: string;
  screenRes: string;
  storageQuotaGb: number | null;
  recommendedPresetId: string;
  recommendationReason: string;
}

export interface ExecutionStepLog {
  tweakId: string;
  title: string;
  command: string;
  status: 'pending' | 'running' | 'done';
  durationMs: number;
}

export interface CustomTweakDraft {
  title: string;
  summary: string;
  category: TweakCategory;
  safety: SafetyLevel;
  applyCmd: string;
  revertCmd: string;
}
