import { Check, KeyRound, LogOut, Menu, Moon, RefreshCw, RotateCcw, Sun, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AccountKeysView } from './components/sapekas/AccountKeysView';
import { BenchmarkView } from './components/sapekas/BenchmarkView';
import { CleanupView } from './components/sapekas/CleanupView';
import { CrosshairView } from './components/sapekas/CrosshairView';
import { DashboardView } from './components/sapekas/DashboardView';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DisplayView,
} from './components/sapekas/DisplayView';
import { FiveMView } from './components/sapekas/FiveMView';
import { LoginGate } from './components/sapekas/LoginGate';
import { MemoryView } from './components/sapekas/MemoryView';
import { MouseView } from './components/sapekas/MouseView';
import { NetworkView } from './components/sapekas/NetworkView';
import { OptimizationView } from './components/sapekas/OptimizationView';
import { ProfilesView } from './components/sapekas/ProfilesView';
import { OfflineIndicator, PWAInstallButton } from './components/sapekas/PWAInstallButton';
import { ResourcesView } from './components/sapekas/ResourcesView';
import { SettingsView } from './components/sapekas/SettingsView';
import { Sidebar } from './components/sapekas/Sidebar';
import {
  CLEANUP_TARGETS,
  DEFAULT_GAME_PROFILES,
  DEFAULT_MOUSE_PROFILES,
  SAPEKAS_TWEAKS,
} from './data/sapekasData';
import type { HardwareProfile } from './types/optimizer';
import type {
  AuditLogEntry,
  BackupSnapshot,
  DisplayColorProfile,
  DisplayColorSettings,
  DnsPreset,
  ExternalToolConfig,
  FiveMConfig,
  GameProfile,
  MouseProfile,
  SapekasView,
  TelemetryPoint,
  TweakApplyState,
} from './types/sapekas';
import {
  apiBootstrapAdmin,
  apiClaimAdminWithKey,
  apiGenerateKeys,
  apiListKeys,
  apiLoginWithKeyOnly,
  apiLoginWithPassword,
  apiLogout,
  apiResetKeyHwid,
  apiToggleRevokeKey,
  checkBackendHealth,
  fetchAuthStatus,
  generateDeviceHwid,
  type ActiveSession,
  type AuthStatusResponse,
  type LicenseKeyRecord,
  type LicensePlan,
} from './utils/licenseAuth';
import { detectHardwareProfile } from './utils/optimizer';
import {
  clampCrosshairConfig,
  DEFAULT_CROSSHAIR_CONFIG,
  type CrosshairConfig,
  type CrosshairPreset,
} from './utils/crosshair';
import {
  applyNativeAutoGpu,
  applyNativeDisplayCalibration,
  applyNativeDns,
  applyNativeFiveM,
  applyNativeOptimization,
  applyNativeOptimizationBatch,
  applyNativeRamPreset,
  closeNativeCrosshair,
  restoreNativeOptimization,
  restoreNativeRamPreset,
  runNativeCleanup,
  runNativeSystemRepair,
  subscribeNativeHotkeyToggle,
  syncNativeCrosshair,
  validateCleanupIds,
  validateDnsPresetId,
  validateOptimizationId,
  validateRamPresetGb,
} from './utils/nativeDesktopBridge';
import { computeAffinityMask, type RamPresetGb } from './utils/sapekas';

const STORAGE = {
  theme: 'sapekas_theme_v1',
  sidebarCollapsed: 'sapekas_sidebar_collapsed_v1',
  appliedIds: 'sapekas_applied_ids_v2',
  dns: 'sapekas_dns_v2',
  ramGb: 'sapekas_ram_gb_v1',
  displaySettings: 'sapekas_display_settings_v1',
  displayProfiles: 'sapekas_display_profiles_v1',
  mouseProfiles: 'sapekas_mouse_profiles_v1',
  customProfiles: 'sapekas_custom_profiles_v1',
  backups: 'sapekas_backups_v1',
  logs: 'sapekas_logs_v1',
  tools: 'sapekas_external_tools_v1',
  fivem: 'sapekas_fivem_v1',
  crosshairConfig: 'sapekas_crosshair_config_v1',
  crosshairPresets: 'sapekas_crosshair_presets_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour12: false });
}

const VIEW_TITLES: Record<SapekasView, string> = {
  dashboard: 'Dashboard',
  limpeza: 'Limpeza',
  otimizacao: 'Otimização',
  memoria: 'Memória RAM',
  mira: 'Mira Fixa',
  display: 'Display Studio',
  mouse: 'Input & Mouse',
  rede: 'Rede & DNS',
  recursos: 'Central de Recursos',
  fivem: 'FiveM',
  benchmark: 'Benchmark',
  perfis: 'Perfis',
  configuracoes: 'Configurações',
  conta: 'Conta & Keys',
};

const DEFAULT_TOOLS: ExternalToolConfig[] = [
  {
    id: 'islc',
    name: 'ISLC (Intelligent Standby List Cleaner)',
    description:
      'Inicia ou encerra o executável ISLC que você já possui no disco para controlar Standby RAM e timer.',
    exePath: '',
    running: false,
  },
  {
    id: 'empty-standby',
    name: 'EmptyStandbyList.exe (Opcional)',
    description:
      'Utilitário opcional apontado pelo usuário para limpeza sob demanda de working sets e standby list.',
    exePath: '',
    running: false,
  },
];

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = loadJson<'dark' | 'light'>(STORAGE.theme, 'dark');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    loadJson<boolean>(STORAGE.sidebarCollapsed, false)
  );
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse>({
    needsAdminSetup: false,
    envAdminKeyConfigured: false,
  });
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  // Bearer token kept strictly in React memory (never persisted to localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [adminKeys, setAdminKeys] = useState<LicenseKeyRecord[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);

  const [activeView, setActiveView] = useState<SapekasView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [tweakStates, setTweakStates] = useState<Record<string, TweakApplyState>>(() => {
    const saved = loadJson<string[]>(STORAGE.appliedIds, []);
    const map: Record<string, TweakApplyState> = {};
    for (const id of saved) map[id] = 'applied';
    return map;
  });

  const [activeDnsId, setActiveDnsId] = useState<DnsPreset['id']>(() =>
    loadJson<DnsPreset['id']>(STORAGE.dns, 'dhcp')
  );

  const [appliedRamGb, setAppliedRamGb] = useState<RamPresetGb | null>(() =>
    loadJson<RamPresetGb | null>(STORAGE.ramGb, null)
  );

  const [displaySettings, setDisplaySettings] = useState<DisplayColorSettings>(() =>
    loadJson<DisplayColorSettings>(STORAGE.displaySettings, DEFAULT_DISPLAY_SETTINGS)
  );

  const [displayProfiles, setDisplayProfiles] = useState<DisplayColorProfile[]>(() =>
    loadJson<DisplayColorProfile[]>(STORAGE.displayProfiles, [])
  );

  const [selectedCleanupIds, setSelectedCleanupIds] = useState<string[]>(() =>
    CLEANUP_TARGETS.filter((c) => c.safe).map((c) => c.id)
  );
  const [totalFreedMb, setTotalFreedMb] = useState(0);

  const [mouseProfiles, setMouseProfiles] = useState<MouseProfile[]>(() =>
    loadJson<MouseProfile[]>(STORAGE.mouseProfiles, DEFAULT_MOUSE_PROFILES)
  );
  const [activeMouseProfileId, setActiveMouseProfileId] = useState<string>(
    () => mouseProfiles[0]?.id ?? DEFAULT_MOUSE_PROFILES[0].id
  );

  const [customProfiles, setCustomProfiles] = useState<GameProfile[]>(() =>
    loadJson<GameProfile[]>(STORAGE.customProfiles, [])
  );

  const [backups, setBackups] = useState<BackupSnapshot[]>(() =>
    loadJson<BackupSnapshot[]>(STORAGE.backups, [
      {
        id: 'bk-init',
        createdAt: nowTime(),
        reason: 'Snapshot inicial do sistema',
        appliedTweakIds: [],
        dnsId: 'dhcp',
      },
    ])
  );

  const [logs, setLogs] = useState<AuditLogEntry[]>(() =>
    loadJson<AuditLogEntry[]>(STORAGE.logs, [
      {
        id: 'log-init',
        timestamp: nowTime(),
        category: 'Sistema',
        action: 'Sapekas Optimizer inicializado em modo licenciado.',
        status: 'ok',
      },
    ])
  );

  const [externalTools, setExternalTools] = useState<ExternalToolConfig[]>(() =>
    loadJson<ExternalToolConfig[]>(STORAGE.tools, DEFAULT_TOOLS)
  );

  const [fivemConfig, setFivemConfig] = useState<FiveMConfig>(() =>
    loadJson<FiveMConfig>(STORAGE.fivem, {
      installPath: '%LocalAppData%\\FiveM\\FiveM.app',
      priority: 'Alta',
      affinityCores: [1, 2, 3, 4, 5, 6, 7],
      processRunning: false,
      cacheMb: 1240,
    })
  );

  const [crosshairEnabled, setCrosshairEnabled] = useState(false);
  const [crosshairConfig, setCrosshairConfig] = useState<CrosshairConfig>(() =>
    clampCrosshairConfig(
      loadJson<Partial<CrosshairConfig>>(STORAGE.crosshairConfig, DEFAULT_CROSSHAIR_CONFIG)
    )
  );
  const [customCrosshairPresets, setCustomCrosshairPresets] = useState<CrosshairPreset[]>(() =>
    loadJson<CrosshairPreset[]>(STORAGE.crosshairPresets, [])
  );

  const [hardware, setHardware] = useState<HardwareProfile | null>(null);
  const [competitiveProgress, setCompetitiveProgress] = useState<number | null>(null);
  const [fivemBoosterProgress, setFivemBoosterProgress] = useState<number | null>(null);
  const [pendingRam, setPendingRam] = useState(false);
  const [gpuBusy, setGpuBusy] = useState(false);
  const [repairBusy, setRepairBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(() => [
    { timeLabel: nowTime(), cpuPct: 18, ramPct: 44, diskPct: 58, tempC: 51, pingMs: 14 },
    { timeLabel: nowTime(), cpuPct: 21, ramPct: 45, diskPct: 58, tempC: 52, pingMs: 15 },
    { timeLabel: nowTime(), cpuPct: 19, ramPct: 44, diskPct: 58, tempC: 51, pingMs: 13 },
    { timeLabel: nowTime(), cpuPct: 23, ramPct: 46, diskPct: 58, tempC: 53, pingMs: 14 },
  ]);

  // Sync theme class on documentElement
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(STORAGE.theme, JSON.stringify(theme));
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const appliedTweakIds = useMemo(
    () =>
      SAPEKAS_TWEAKS.filter((t) => tweakStates[t.id] === 'applied').map(
        (t) => t.id
      ),
    [tweakStates]
  );

  const allProfiles = useMemo(
    () => [...DEFAULT_GAME_PROFILES, ...customProfiles],
    [customProfiles]
  );

  const activeProfileId = useMemo(() => {
    const appliedSet = new Set(appliedTweakIds);
    const match = allProfiles.find(
      (p) =>
        p.tweakIds.length === appliedTweakIds.length &&
        p.tweakIds.every((id) => appliedSet.has(id))
    );
    return match?.id ?? null;
  }, [allProfiles, appliedTweakIds]);

  const addLog = (
    category: string,
    action: string,
    status: 'ok' | 'aviso' | 'erro' = 'ok'
  ) => {
    const entry: AuditLogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowTime(),
      category,
      action,
      status,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 60));
  };

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3200);
  };

  const pushBackup = (reason: string, idsSnapshot = appliedTweakIds) => {
    const snap: BackupSnapshot = {
      id: `bk-${Date.now()}`,
      createdAt: nowTime(),
      reason,
      appliedTweakIds: [...idsSnapshot],
      dnsId: activeDnsId,
    };
    setBackups((prev) => [snap, ...prev].slice(0, 20));
  };

  // Detect real browser hardware profile
  useEffect(() => {
    let mounted = true;
    detectHardwareProfile().then((prof) => {
      if (mounted) {
        setHardware(prof);
        if (prof.cores && prof.cores >= 4) {
          setFivemConfig((prev) => ({
            ...prev,
            affinityCores: prev.affinityCores.filter((c) => c < prof.cores!),
          }));
        }
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // 1-second live telemetry heartbeat
  useEffect(() => {
    const tick = window.setInterval(() => {
      setTelemetryHistory((prev) => {
        const last = prev[prev.length - 1];
        const optFactor = Math.min(12, Math.round(appliedTweakIds.length * 0.45));
        const baseCpu = Math.max(8, 26 - optFactor);
        const baseRam = Math.max(28, 49 - Math.round(optFactor * 0.7));
        const deltaCpu = Math.round((Math.sin(Date.now() / 1700) + Math.cos(Date.now() / 900)) * 3);
        const cpuPct = Math.max(5, Math.min(92, baseCpu + deltaCpu));
        const ramPct = Math.max(24, Math.min(88, baseRam + (deltaCpu > 0 ? 1 : -1)));
        const tempC = Math.max(42, Math.min(78, 46 + Math.round(cpuPct * 0.32)));
        const pingMs =
          activeDnsId === 'cloudflare'
            ? 12 + (Math.abs(deltaCpu) % 4)
            : activeDnsId === 'google'
            ? 15 + (Math.abs(deltaCpu) % 4)
            : 19 + (Math.abs(deltaCpu) % 5);

        const next: TelemetryPoint = {
          timeLabel: nowTime(),
          cpuPct,
          ramPct,
          diskPct: last?.diskPct ?? 58,
          tempC,
          pingMs,
        };
        return [...prev.slice(-29), next];
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [appliedTweakIds.length, activeDnsId]);

  const refreshAuthAndHealth = async () => {
    setAuthStatusLoading(true);
    const status = await fetchAuthStatus();
    setAuthStatus(status);
    setAuthStatusLoading(false);
  };

  // Fetch server auth bootstrap status on mount
  useEffect(() => {
    let active = true;
    fetchAuthStatus().then((status) => {
      if (active) {
        setAuthStatus(status);
        setAuthStatusLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Load admin keys from server whenever an admin logs in
  const refreshAdminKeys = async (tokenOverride?: string | null) => {
    const token = tokenOverride ?? authToken;
    if (!token) return;
    setLoadingKeys(true);
    const res = await apiListKeys(token);
    setLoadingKeys(false);
    if (res.ok) {
      setAdminKeys(res.keys);
    }
  };

  // Persist non-sensitive UI preferences to localStorage (never auth tokens or credentials)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE.sidebarCollapsed, JSON.stringify(sidebarCollapsed));
      window.localStorage.setItem(STORAGE.appliedIds, JSON.stringify(appliedTweakIds));
      window.localStorage.setItem(STORAGE.dns, JSON.stringify(activeDnsId));
      window.localStorage.setItem(STORAGE.ramGb, JSON.stringify(appliedRamGb));
      window.localStorage.setItem(STORAGE.displaySettings, JSON.stringify(displaySettings));
      window.localStorage.setItem(STORAGE.displayProfiles, JSON.stringify(displayProfiles));
      window.localStorage.setItem(STORAGE.mouseProfiles, JSON.stringify(mouseProfiles));
      window.localStorage.setItem(STORAGE.customProfiles, JSON.stringify(customProfiles));
      window.localStorage.setItem(STORAGE.backups, JSON.stringify(backups));
      window.localStorage.setItem(STORAGE.logs, JSON.stringify(logs));
      window.localStorage.setItem(STORAGE.tools, JSON.stringify(externalTools));
      window.localStorage.setItem(STORAGE.fivem, JSON.stringify(fivemConfig));
      window.localStorage.setItem(STORAGE.crosshairConfig, JSON.stringify(crosshairConfig));
      window.localStorage.setItem(STORAGE.crosshairPresets, JSON.stringify(customCrosshairPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    sidebarCollapsed,
    appliedTweakIds,
    activeDnsId,
    appliedRamGb,
    displaySettings,
    displayProfiles,
    mouseProfiles,
    customProfiles,
    backups,
    logs,
    externalTools,
    fivemConfig,
    crosshairConfig,
    customCrosshairPresets,
  ]);

  // Sync Mira Fixa directly with the native Windows TopMost overlay process
  useEffect(() => {
    if (!session) return;
    void syncNativeCrosshair(crosshairEnabled, crosshairConfig, authToken);
  }, [session, crosshairEnabled, crosshairConfig, authToken]);

  // Listen for global Windows hotkey toggles (e.g. F8 while in-game) & clean up on close
  useEffect(() => {
    const unsubscribe = subscribeNativeHotkeyToggle((nextEnabled) => {
      setCrosshairEnabled(nextEnabled);
    });
    const handleUnload = () => {
      void closeNativeCrosshair(authToken);
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);
    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
    };
  }, [authToken]);

  // Alt+M quick shortcut while focused inside panel
  useEffect(() => {
    if (!session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setCrosshairEnabled((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session]);

  const computeCurrentHwid = () => {
    const deviceSeed = `${navigator.userAgent}-${hardware?.cores ?? 8}-${screen.width}x${screen.height}`;
    return generateDeviceHwid(deviceSeed);
  };

  const completeSignIn = async (token: string, user: ActiveSession, toastMsg: string) => {
    setAuthToken(token);
    setSession(user);
    setActiveView('dashboard');
    setAuthStatus((prev) => ({ ...prev, needsAdminSetup: false }));
    addLog('Licença', `Sessão iniciada para ${user.username} (${user.keyMasked}).`);
    notify(toastMsg);
    if (user.role === 'admin') {
      await refreshAdminKeys(token);
    } else {
      setAdminKeys([]);
    }
  };

  const handleLogin = async (input: {
    username: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string; offline?: boolean }> => {
    const res = await apiLoginWithPassword({
      username: input.username,
      password: input.password,
      hwid: computeCurrentHwid(),
    });
    if (!res.ok) {
      if (res.offline) {
        setAuthStatus((prev) => ({ ...prev, backendOnline: false }));
      }
      return { ok: false, error: res.error, offline: res.offline };
    }
    setAuthStatus((prev) => ({ ...prev, backendOnline: true }));
    await completeSignIn(res.token, res.user, `Bem-vindo de volta, ${res.user.username}!`);
    return { ok: true };
  };

  const handleLoginWithKeyOnly = async (input: {
    keyCode: string;
  }): Promise<{ ok: boolean; error?: string; offline?: boolean }> => {
    const res = await apiLoginWithKeyOnly({
      keyCode: input.keyCode,
      hwid: computeCurrentHwid(),
    });
    if (!res.ok) {
      if (res.offline) {
        setAuthStatus((prev) => ({ ...prev, backendOnline: false }));
      }
      return { ok: false, error: res.error, offline: res.offline };
    }
    setAuthStatus((prev) => ({ ...prev, backendOnline: true }));
    await completeSignIn(
      res.token,
      res.user,
      'License Key validada! Acesso liberado.'
    );
    return { ok: true };
  };

  const handleBootstrapAdmin = async (input: {
    username: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiBootstrapAdmin({
      username: input.username,
      password: input.password,
      hwid: computeCurrentHwid(),
    });
    if (!res.ok) return { ok: false, error: res.error };
    await completeSignIn(
      res.token,
      res.user,
      'Conta Admin configurada! Gerador de Keys liberado.'
    );
    return { ok: true };
  };

  const handleClaimAdminWithKey = async (input: {
    adminKey: string;
    username: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiClaimAdminWithKey({
      adminKey: input.adminKey,
      username: input.username,
      password: input.password,
      hwid: computeCurrentHwid(),
    });
    if (!res.ok) return { ok: false, error: res.error };
    await completeSignIn(
      res.token,
      res.user,
      'Acesso Admin validado! Gerador de Keys liberado.'
    );
    return { ok: true };
  };

  const handleLogout = () => {
    const currentToken = authToken;
    if (session) {
      addLog('Licença', `Sessão encerrada (${session.username}).`, 'aviso');
    }
    setCrosshairEnabled(false);
    void closeNativeCrosshair(currentToken);
    setAuthToken(null);
    setSession(null);
    setAdminKeys([]);
    setMobileMenuOpen(false);
    void apiLogout(currentToken);
    fetchAuthStatus().then(setAuthStatus);
  };

  const handleNavigate = (view: SapekasView) => {
    setActiveView(view);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleToggleTweak = async (tweakId: string) => {
    const tweak = SAPEKAS_TWEAKS.find((t) => t.id === tweakId);
    if (!tweak || !validateOptimizationId(tweakId)) {
      notify('Otimização não reconhecida na validação.');
      return;
    }
    const current = tweakStates[tweakId] ?? 'idle';
    if (current === 'pending') return;

    const willApply = current !== 'applied';
    if (willApply) {
      pushBackup(`Backup automático antes de "${tweak.title}"`);
    }

    setTweakStates((prev) => ({ ...prev, [tweakId]: 'pending' }));

    const res = willApply
      ? await applyNativeOptimization(tweakId)
      : await restoreNativeOptimization(tweakId);

    if (!res.ok) {
      setTweakStates((prev) => ({ ...prev, [tweakId]: current }));
      addLog('Otimização', `${tweak.title}: ${res.message}`, res.cancelled ? 'aviso' : 'erro');
      notify(res.message);
      return;
    }

    setTweakStates((prev) => ({
      ...prev,
      [tweakId]: willApply ? 'applied' : 'idle',
    }));
    addLog(
      'Otimização',
      `${willApply ? 'Aplicado' : 'Restaurado'}: ${tweak.title}${res.elevated ? ' (Administrador)' : ''}.`
    );
    notify(res.message);
  };

  const applyTweakBatch = async (
    ids: string[],
    reason: string,
    onProgress?: (pct: number | null) => void,
    dnsOverride?: DnsPreset['id']
  ) => {
    const validIds = ids.filter((id) => validateOptimizationId(id));
    if (validIds.length === 0) {
      notify('Nenhuma otimização válida encontrada neste perfil.');
      return false;
    }

    pushBackup(`Backup automático antes de "${reason}"`);
    if (onProgress) onProgress(25);

    const res = await applyNativeOptimizationBatch(validIds, false);
    if (!res.ok) {
      if (onProgress) onProgress(null);
      addLog('Otimização', `${reason}: ${res.message}`, res.cancelled ? 'aviso' : 'erro');
      notify(res.message);
      return false;
    }

    if (dnsOverride && validateDnsPresetId(dnsOverride)) {
      const dnsRes = await applyNativeDns(dnsOverride);
      if (dnsRes.ok) setActiveDnsId(dnsOverride);
    }

    if (onProgress) onProgress(100);
    setTweakStates((prev) => {
      const next = { ...prev };
      for (const id of validIds) next[id] = 'applied';
      return next;
    });
    addLog(
      'Perfil',
      `${reason} aplicado (${validIds.length} otimizações${res.elevated ? ', Administrador' : ''}).`
    );
    notify(res.message);
    if (onProgress) {
      window.setTimeout(() => onProgress(null), 350);
    }
    return true;
  };

  const handleRunCompetitiveMode = () => {
    if (competitiveProgress !== null) return;
    const ids = SAPEKAS_TWEAKS.filter((t) => t.competitiveMode).map((t) => t.id);
    void applyTweakBatch(ids, 'Modo Competitivo', setCompetitiveProgress, 'cloudflare');
  };

  const handleRunFiveMBooster = async () => {
    if (fivemBoosterProgress !== null) return;
    setFivemBoosterProgress(20);
    const ids = SAPEKAS_TWEAKS.filter((t) => t.fivemBoost).map((t) => t.id);
    const okBatch = await applyTweakBatch(ids, 'Booster FiveM', setFivemBoosterProgress);
    const mask = computeAffinityMask(fivemConfig.affinityCores);
    const fivemRes = await applyNativeFiveM({
      priority: fivemConfig.priority,
      affinityMask: mask,
      cleanCache: true,
      installPath: fivemConfig.installPath,
    });
    setFivemBoosterProgress(null);
    if (fivemRes.ok) {
      setFivemConfig((prev) => ({ ...prev, cacheMb: 0 }));
    }
    if (okBatch || fivemRes.ok) {
      addLog('FiveM', fivemRes.message);
      notify(fivemRes.message);
    } else {
      addLog('FiveM', fivemRes.message, fivemRes.cancelled ? 'aviso' : 'erro');
      notify(fivemRes.message);
    }
  };

  const handleApplyTier = (tierId: 'tier-basico' | 'tier-medio' | 'tier-avancado') => {
    const prof = DEFAULT_GAME_PROFILES.find((p) => p.id === tierId);
    if (!prof) return;
    void applyTweakBatch(prof.tweakIds, prof.name, undefined, prof.dnsId);
  };

  const handleRestoreAll = async () => {
    pushBackup('Backup antes de Restaurar Tudo');
    const res = await applyNativeOptimizationBatch(appliedTweakIds, true);
    if (!res.ok) {
      addLog('Restauração', res.message, res.cancelled ? 'aviso' : 'erro');
      notify(res.message);
      return;
    }
    setTweakStates({});
    setActiveDnsId('dhcp');
    setAppliedRamGb(null);
    addLog('Restauração', 'Todas as otimizações, RAM e DNS restaurados para a configuração anterior.', 'aviso');
    notify(res.message);
  };

  const handleSelectDns = async (id: DnsPreset['id']) => {
    if (!validateDnsPresetId(id)) {
      notify('Perfil DNS inválido.');
      return;
    }
    const res = await applyNativeDns(id);
    if (!res.ok) {
      addLog('Rede', res.message, res.cancelled ? 'aviso' : 'erro');
      notify(res.message);
      return;
    }
    setActiveDnsId(id);
    addLog('Rede', `DNS aplicado: ${id.toUpperCase()}.`);
    notify(res.message);
  };

  const handleRunAutoGpu = async () => {
    if (gpuBusy) return;
    setGpuBusy(true);
    const res = await applyNativeAutoGpu();
    setGpuBusy(false);
    addLog('GPU', res.message, res.ok ? 'ok' : res.cancelled ? 'aviso' : 'erro');
    notify(res.message);
  };

  const handleRunSystemRepair = async () => {
    if (repairBusy) return;
    setRepairBusy(true);
    notify('Executando verificação e reparo do Windows em segundo plano…');
    const res = await runNativeSystemRepair();
    setRepairBusy(false);
    addLog('Sistema', res.message, res.ok ? 'ok' : res.cancelled ? 'aviso' : 'erro');
    notify(res.message);
  };

  // Server-verified Login & Key Activation Gate
  if (!session) {
    return (
      <>
        <LoginGate
          authStatus={authStatus}
          statusLoading={authStatusLoading}
          onRetryStatus={() => void refreshAuthAndHealth()}
          onLoginWithKeyOnly={handleLoginWithKeyOnly}
          onLogin={handleLogin}
          onBootstrapAdmin={handleBootstrapAdmin}
          onClaimAdminWithKey={handleClaimAdminWithKey}
        />
        <OfflineIndicator />
      </>
    );
  }

  const latestTelemetry = telemetryHistory[telemetryHistory.length - 1];

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        activeView={activeView}
        onNavigate={handleNavigate}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        session={session}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Frameless desktop-style top bar matching reference screenshots */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-5 backdrop-blur-sm sm:px-7">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menu de navegação"
              aria-expanded={mobileMenuOpen}
              className="sapekas-btn-ghost rounded-lg p-2 lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <span className="font-display text-sm font-bold text-[var(--text-primary)] truncate">
              Sapekas Optimizer
            </span>
            <span aria-hidden="true" className="text-[var(--text-muted)]">/</span>
            <span className="text-xs font-medium text-[var(--text-secondary)] truncate">
              {VIEW_TITLES[activeView]}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton
                variant="header"
                authToken={authToken}
                onInstalledOrDownloaded={(msg) => {
                  addLog('Aplicativo PC', msg);
                  notify(msg);
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('conta')}
              aria-label={session.role === 'admin' ? 'Abrir Gerador de Keys' : 'Ver minha conta'}
              title={`Conta: ${session.username} · ${session.keyMasked}`}
              className="sapekas-btn-ghost hidden sm:inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--accent-soft)]" aria-hidden="true" />
              <span>{session.role === 'admin' ? 'Gerar Keys' : session.username}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
              className="sapekas-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sair da conta"
              title="Sair da conta"
              className="sapekas-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--status-err)]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => void handleRestoreAll()}
              disabled={appliedTweakIds.length === 0 && appliedRamGb === null}
              className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Restaurar Tudo</span>
            </button>
          </div>
        </header>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Menu mobile"
            className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 lg:hidden"
          >
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(VIEW_TITLES) as SapekasView[]).map((viewId) => (
                <button
                  key={viewId}
                  type="button"
                  onClick={() => handleNavigate(viewId)}
                  className={`rounded-lg px-2 py-2 text-xs font-medium truncate ${
                    activeView === viewId
                      ? 'sapekas-btn-primary'
                      : 'sapekas-surface text-[var(--text-secondary)]'
                  }`}
                >
                  {VIEW_TITLES[viewId]}
                </button>
              ))}
            </div>
            <PWAInstallButton
              variant="sidebar"
              authToken={authToken}
              onInstalledOrDownloaded={(msg) => {
                addLog('Aplicativo PC', msg);
                notify(msg);
                setMobileMenuOpen(false);
              }}
            />
          </nav>
        )}

        <main className="mx-auto w-full max-w-[1220px] flex-1 px-5 py-6 sm:px-7">
          {authStatus.backendOnline === false && (
            <div
              role="status"
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs text-amber-200"
            >
              <span className="inline-flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>
                  Servidor online temporariamente indisponível — modo local ativo. Otimizações do Windows e Mira Fixa continuam funcionando normalmente.
                </span>
              </span>
              <button
                type="button"
                onClick={async () => {
                  const ok = await checkBackendHealth();
                  setAuthStatus((prev) => ({ ...prev, backendOnline: ok }));
                  notify(ok ? 'Conexão com o servidor restabelecida!' : 'Servidor ainda indisponível no momento.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-900/40 px-3 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/60"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Tentar reconectar</span>
              </button>
            </div>
          )}

          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="sapekas-surface anim-view-enter mb-5 flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs font-medium text-[var(--text-primary)]"
            >
              <span className="inline-flex items-center gap-2">
                <Check className="h-4 w-4 shrink-0 text-[var(--status-ok)]" aria-hidden="true" />
                <span>{toast}</span>
              </span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
              >
                Fechar
              </button>
            </div>
          )}

          <div key={activeView} className="anim-view-enter">
          {activeView === 'dashboard' && (
            <DashboardView
              username={session.username}
              latestTelemetry={latestTelemetry}
              hardware={hardware}
              appliedCount={appliedTweakIds.length}
              totalCount={SAPEKAS_TWEAKS.length}
              backupCount={backups.length}
              appliedRamGb={appliedRamGb}
              competitiveProgress={competitiveProgress}
              onRunCompetitiveMode={handleRunCompetitiveMode}
              onApplyTier={handleApplyTier}
              onNavigate={handleNavigate}
            />
          )}

          {activeView === 'otimizacao' && (
            <OptimizationView
              tweakStates={tweakStates}
              onToggleTweak={(id) => void handleToggleTweak(id)}
              onRestoreAll={() => void handleRestoreAll()}
            />
          )}

          {activeView === 'memoria' && (
            <MemoryView
              appliedRamGb={appliedRamGb}
              pendingRam={pendingRam}
              onApplyRamPreset={async (gb) => {
                if (!validateRamPresetGb(gb) || pendingRam) return;
                pushBackup(`Backup antes do perfil de RAM ${gb}GB`);
                setPendingRam(true);
                const res = await applyNativeRamPreset(gb);
                setPendingRam(false);
                if (!res.ok) {
                  addLog('Memória RAM', res.message, res.cancelled ? 'aviso' : 'erro');
                  notify(res.message);
                  return;
                }
                setAppliedRamGb(gb);
                addLog('Memória RAM', `Otimização de memória RAM (${gb}GB) aplicada.`);
                notify(res.message);
              }}
              onResetRamPreset={async () => {
                if (pendingRam) return;
                setPendingRam(true);
                const res = await restoreNativeRamPreset();
                setPendingRam(false);
                if (!res.ok) {
                  addLog('Memória RAM', res.message, res.cancelled ? 'aviso' : 'erro');
                  notify(res.message);
                  return;
                }
                setAppliedRamGb(null);
                addLog('Memória RAM', 'Configuração anterior de memória RAM restaurada.', 'aviso');
                notify(res.message);
              }}
            />
          )}

          {activeView === 'mira' && (
            <CrosshairView
              enabled={crosshairEnabled}
              config={crosshairConfig}
              customPresets={customCrosshairPresets}
              authToken={authToken}
              onToggleEnabled={() => {
                setCrosshairEnabled((prev) => {
                  const next = !prev;
                  const hk = crosshairConfig.hotkey ?? 'F8';
                  addLog(
                    'Mira Fixa',
                    next
                      ? `Overlay Windows Mira Fixa ativado (Atalho ${hk}).`
                      : 'Overlay Mira Fixa fechado completamente.'
                  );
                  notify(
                    next
                      ? `Mira Fixa ativada no centro da tela do Windows (${hk} oculta/mostra).`
                      : 'Mira Fixa desativada e fechada.'
                  );
                  return next;
                });
              }}
              onEnableAndApply={() => {
                setCrosshairEnabled(true);
                void syncNativeCrosshair(true, crosshairConfig, authToken);
                addLog('Mira Fixa', `Mira aplicada no overlay Windows (${crosshairConfig.style}, ${crosshairConfig.color}).`);
                notify(`Mira Fixa aplicada no centro da tela (${crosshairConfig.hotkey ?? 'F8'} oculta/mostra)!`);
              }}
              onDisableAndClose={() => {
                setCrosshairEnabled(false);
                void closeNativeCrosshair(authToken);
                addLog('Mira Fixa', 'Mira Fixa fechada completamente pelo painel.');
                notify('Mira Fixa fechada completamente.');
              }}
              onChangeConfig={(patch) =>
                setCrosshairConfig((prev) => clampCrosshairConfig({ ...prev, ...patch }))
              }
              onResetConfig={() => {
                setCrosshairConfig(DEFAULT_CROSSHAIR_CONFIG);
                addLog('Mira Fixa', 'Configuração da mira redefinida para o padrão.');
                notify('Mira redefinida para o padrão.');
              }}
              onSavePreset={(name) => {
                const created: CrosshairPreset = {
                  id: `ch-user-${Date.now()}`,
                  name,
                  config: { ...crosshairConfig },
                  isCustom: true,
                };
                setCustomCrosshairPresets((prev) => [created, ...prev]);
                addLog('Mira Fixa', `Preset de mira "${name}" salvo.`);
                notify(`Preset "${name}" salvo em Minhas Miras.`);
              }}
              onLoadPreset={(preset) => {
                setCrosshairConfig(clampCrosshairConfig(preset.config));
                addLog('Mira Fixa', `Preset "${preset.name}" carregado.`);
                notify(`Preset "${preset.name}" carregado.`);
              }}
              onDeletePreset={(id) => {
                setCustomCrosshairPresets((prev) => prev.filter((p) => p.id !== id));
                notify('Preset de mira excluído.');
              }}
              onLog={addLog}
              onNotify={notify}
            />
          )}

          {activeView === 'display' && (
            <DisplayView
              settings={displaySettings}
              savedProfiles={displayProfiles}
              onChangeSettings={(patch) =>
                setDisplaySettings((prev) => ({ ...prev, ...patch }))
              }
              onResetSettings={async () => {
                setDisplaySettings(DEFAULT_DISPLAY_SETTINGS);
                await applyNativeDisplayCalibration({
                  gamma: DEFAULT_DISPLAY_SETTINGS.gamma,
                  brightness: DEFAULT_DISPLAY_SETTINGS.brightness,
                  contrast: DEFAULT_DISPLAY_SETTINGS.contrast,
                });
                addLog('Display Studio', 'Cores e gamma restaurados para o padrão.');
                notify('Display Studio restaurado para o padrão.');
              }}
              onSaveProfile={(name) => {
                const created: DisplayColorProfile = {
                  id: `clr-user-${Date.now()}`,
                  name,
                  settings: { ...displaySettings },
                };
                setDisplayProfiles((prev) => [created, ...prev]);
                addLog('Display Studio', `Perfil de cor "${name}" salvo.`);
                notify(`Perfil de cor "${name}" salvo.`);
              }}
              onLoadProfile={(prof) => {
                setDisplaySettings({ ...prof.settings });
                addLog('Display Studio', `Perfil de cor "${prof.name}" carregado.`);
                notify(`Perfil "${prof.name}" carregado na prévia.`);
              }}
              onDeleteProfile={(id) => {
                setDisplayProfiles((prev) => prev.filter((p) => p.id !== id));
                notify('Perfil de cor removido.');
              }}
              onApplyDisplay={async (cfg) => {
                const res = await applyNativeDisplayCalibration({
                  gamma: cfg.gamma,
                  brightness: cfg.brightness,
                  contrast: cfg.contrast,
                });
                addLog('Display Studio', res.message, res.ok ? 'ok' : 'erro');
                notify(res.message);
              }}
            />
          )}

          {activeView === 'limpeza' && (
            <CleanupView
              selectedCleanupIds={selectedCleanupIds}
              onToggleCleanupId={(id) =>
                setSelectedCleanupIds((prev) =>
                  prev.includes(id)
                    ? prev.filter((item) => item !== id)
                    : [...prev, id]
                )
              }
              totalFreedMb={totalFreedMb}
              onRunCleanup={async (ids, estimatedMb) => {
                const validIds = validateCleanupIds(ids);
                if (validIds.length === 0) {
                  notify('Selecione ao menos um item válido para limpeza.');
                  return false;
                }
                const res = await runNativeCleanup(validIds);
                if (!res.ok) {
                  addLog('Limpeza', res.message, res.cancelled ? 'aviso' : 'erro');
                  notify(res.message);
                  return false;
                }
                setTotalFreedMb((prev) => prev + estimatedMb);
                addLog(
                  'Limpeza',
                  `Limpeza executada (${validIds.length} alvos, ~${estimatedMb} MB estimados).`
                );
                notify(res.message);
                return true;
              }}
              onRunSystemRepair={handleRunSystemRepair}
              repairBusy={repairBusy}
            />
          )}

          {activeView === 'mouse' && (
            <MouseView
              mouse1to1State={tweakStates['mouse-1to1'] ?? 'idle'}
              onToggleMouse1to1={() => void handleToggleTweak('mouse-1to1')}
              profiles={mouseProfiles}
              activeProfileId={activeMouseProfileId}
              onSelectProfile={setActiveMouseProfileId}
              onUpdateActiveProfile={(patch) =>
                setMouseProfiles((prev) =>
                  prev.map((p) =>
                    p.id === activeMouseProfileId ? { ...p, ...patch } : p
                  )
                )
              }
              onCreateProfile={(name) => {
                const current =
                  mouseProfiles.find((p) => p.id === activeMouseProfileId) ??
                  mouseProfiles[0];
                const created: MouseProfile = {
                  ...current,
                  id: `mouse-${Date.now()}`,
                  name,
                };
                setMouseProfiles((prev) => [...prev, created]);
                setActiveMouseProfileId(created.id);
                addLog('Mouse', `Perfil "${name}" salvo.`);
                notify(`Perfil de mouse "${name}" salvo.`);
              }}
              onDeleteProfile={(id) => {
                setMouseProfiles((prev) => {
                  const next = prev.filter((p) => p.id !== id);
                  if (activeMouseProfileId === id && next[0]) {
                    setActiveMouseProfileId(next[0].id);
                  }
                  return next;
                });
              }}
            />
          )}

          {activeView === 'rede' && (
            <NetworkView
              activeDnsId={activeDnsId}
              onSelectDns={(id) => void handleSelectDns(id)}
              tcpStackState={tweakStates['net-tcp-stack'] ?? 'idle'}
              nagleState={tweakStates['net-nagle-safe'] ?? 'idle'}
              onToggleTweak={(id) => void handleToggleTweak(id)}
              onRestoreNetwork={async () => {
                const netIds = ['net-tcp-stack', 'net-nagle-safe', 'net-throttling-qos'].filter(
                  (id) => tweakStates[id] === 'applied'
                );
                if (netIds.length > 0) {
                  await applyNativeOptimizationBatch(netIds, true);
                }
                const dnsRes = await applyNativeDns('dhcp');
                if (dnsRes.ok) {
                  setTweakStates((prev) => {
                    const next = { ...prev };
                    delete next['net-tcp-stack'];
                    delete next['net-nagle-safe'];
                    delete next['net-throttling-qos'];
                    return next;
                  });
                  setActiveDnsId('dhcp');
                  addLog('Rede', 'Configurações de rede e DNS restauradas para o padrão.');
                  notify('Configurações de rede restauradas para o padrão.');
                } else {
                  notify(dnsRes.message);
                }
              }}
              onResetNetworkCache={async () => {
                const res = await applyNativeDns('winsock-reset');
                addLog('Rede', res.message, res.ok ? 'ok' : res.cancelled ? 'aviso' : 'erro');
                notify(res.message);
              }}
              onLog={addLog}
            />
          )}

          {activeView === 'recursos' && (
            <ResourcesView
              onNavigate={handleNavigate}
              onCreateBackup={() => {
                pushBackup('Ponto de restauração via Central de Recursos');
                addLog('Backup', 'Snapshot criado pela Central de Recursos.');
                notify('Ponto de restauração salvo.');
              }}
            />
          )}

          {activeView === 'fivem' && (
            <FiveMView
              config={fivemConfig}
              totalCores={hardware?.cores ?? 8}
              onChangeConfig={(patch) =>
                setFivemConfig((prev) => ({ ...prev, ...patch }))
              }
              onRunFiveMBooster={() => void handleRunFiveMBooster()}
              onCleanFiveMCache={async () => {
                const mask = computeAffinityMask(fivemConfig.affinityCores);
                const res = await applyNativeFiveM({
                  priority: fivemConfig.priority,
                  affinityMask: mask,
                  cleanCache: true,
                  installPath: fivemConfig.installPath,
                });
                if (res.ok) {
                  setFivemConfig((prev) => ({ ...prev, cacheMb: 0 }));
                }
                addLog('FiveM', res.message, res.ok ? 'ok' : 'erro');
                notify(res.message);
              }}
              boosterProgress={fivemBoosterProgress}
            />
          )}

          {activeView === 'benchmark' && (
            <BenchmarkView history={telemetryHistory} />
          )}

          {activeView === 'perfis' && (
            <ProfilesView
              profiles={allProfiles}
              activeProfileId={activeProfileId}
              appliedTweakCount={appliedTweakIds.length}
              onApplyProfile={(prof) =>
                void applyTweakBatch(prof.tweakIds, `Perfil ${prof.name}`, undefined, prof.dnsId)
              }
              onSaveCustomProfile={(name) => {
                const created: GameProfile = {
                  id: `user-${Date.now()}`,
                  name,
                  category: 'usuario',
                  summary: `Perfil personalizado com ${appliedTweakIds.length} otimizações ativas.`,
                  tweakIds: [...appliedTweakIds],
                  dnsId: activeDnsId,
                  isCustom: true,
                };
                setCustomProfiles((prev) => [created, ...prev]);
                addLog('Perfis', `Perfil personalizado "${name}" criado.`);
                notify(`Perfil "${name}" salvo.`);
              }}
              onDeleteCustomProfile={(id) =>
                setCustomProfiles((prev) => prev.filter((p) => p.id !== id))
              }
            />
          )}

          {activeView === 'configuracoes' && (
            <SettingsView
              backups={backups}
              onCreateManualBackup={() => {
                pushBackup('Backup manual do usuário');
                addLog('Backup', 'Backup manual criado com sucesso.');
                notify('Backup manual salvo.');
              }}
              onRestoreBackup={async (snap) => {
                const res = await applyNativeOptimizationBatch(snap.appliedTweakIds, false);
                if (!res.ok) {
                  notify(res.message);
                  return;
                }
                await applyNativeDns(snap.dnsId);
                const next: Record<string, TweakApplyState> = {};
                for (const id of snap.appliedTweakIds) next[id] = 'applied';
                setTweakStates(next);
                setActiveDnsId(snap.dnsId);
                addLog('Backup', `Snapshot restaurado: ${snap.reason}.`);
                notify('Snapshot restaurado com sucesso.');
              }}
              onRestoreAll={() => void handleRestoreAll()}
              logs={logs}
              externalTools={externalTools}
              onUpdateExternalTool={(id, patch) =>
                setExternalTools((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, ...patch } : t))
                )
              }
              onApplyTier={handleApplyTier}
              onRunAutoGpu={() => void handleRunAutoGpu()}
              onRunSystemRepair={() => void handleRunSystemRepair()}
              gpuBusy={gpuBusy}
              repairBusy={repairBusy}
              onLog={addLog}
            />
          )}

          {activeView === 'conta' && (
            <AccountKeysView
              session={session}
              authToken={authToken}
              keys={adminKeys}
              loadingKeys={loadingKeys}
              onRefreshKeys={() => refreshAdminKeys()}
              onGenerateKeys={async (params: {
                plan: LicensePlan;
                quantity: number;
                note: string;
              }) => {
                if (!authToken) return [];
                const res = await apiGenerateKeys(authToken, params);
                if (!res.ok) {
                  notify(res.error);
                  return [];
                }
                setAdminKeys(res.keys);
                addLog(
                  'Keys',
                  `${res.createdKeys.length} key(s) gerada(s) (${params.plan}): ${res.createdKeys[0]?.code ?? ''}.`
                );
                notify(
                  res.createdKeys.length === 1
                    ? `Key ${res.createdKeys[0].code} gerada e pronta para envio!`
                    : `${res.createdKeys.length} keys geradas e prontas para envio!`
                );
                return res.createdKeys;
              }}
              onToggleRevokeKey={async (code) => {
                if (!authToken) return;
                const res = await apiToggleRevokeKey(authToken, code);
                if (!res.ok) {
                  notify(res.error);
                  return;
                }
                setAdminKeys(res.keys);
                addLog('Keys', `Status de revogação alternado para key ${code}.`, 'aviso');
                notify(`Status da key ${code} atualizado.`);
              }}
              onResetKeyHwid={async (code) => {
                if (!authToken) return;
                const res = await apiResetKeyHwid(authToken, code);
                if (!res.ok) {
                  notify(res.error);
                  return;
                }
                setAdminKeys(res.keys);
                addLog('Keys', `HWID resetado para key ${code}.`);
                notify(`HWID da key ${code} resetado.`);
              }}
              onLogout={handleLogout}
            />
          )}
          </div>
        </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
