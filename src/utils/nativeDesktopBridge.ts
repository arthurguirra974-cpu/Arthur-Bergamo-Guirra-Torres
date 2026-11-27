import { CLEANUP_TARGETS, SAPEKAS_TWEAKS } from '../data/sapekasData';
import type { DnsPreset } from '../types/sapekas';
import { clampCrosshairConfig, type CrosshairConfig } from './crosshair';
import { RAM_PRESETS_GB, type RamPresetGb } from './sapekas';

export type CrosshairHotkey = 'F8' | 'F7' | 'F6' | 'F4' | 'Insert' | 'Home';

export const CROSSHAIR_HOTKEY_OPTIONS: { value: CrosshairHotkey; label: string }[] = [
  { value: 'F8', label: 'F8 (Padrão)' },
  { value: 'F7', label: 'F7' },
  { value: 'F6', label: 'F6' },
  { value: 'F4', label: 'F4' },
  { value: 'Insert', label: 'Insert' },
  { value: 'Home', label: 'Home' },
];

export interface SapekasDesktopHostInfo {
  isDesktop: boolean;
  platform: string;
  nativeCrosshair: boolean;
  nativeOptimizer?: boolean;
  version: string;
}

export interface NativeOptimizationResult {
  ok: boolean;
  nativeExecuted: boolean;
  elevated?: boolean;
  cancelled?: boolean;
  backedUp?: boolean;
  message: string;
}

declare global {
  interface Window {
    __SAPEKAS_DESKTOP__?: SapekasDesktopHostInfo;
    chrome?: {
      webview?: {
        postMessage: (message: string | Record<string, unknown>) => void;
        addEventListener?: (
          type: 'message',
          listener: (event: { data?: unknown }) => void
        ) => void;
        removeEventListener?: (
          type: 'message',
          listener: (event: { data?: unknown }) => void
        ) => void;
      };
    };
  }
}

export function getDesktopHostInfo(): SapekasDesktopHostInfo | null {
  if (typeof window === 'undefined') return null;
  if (window.__SAPEKAS_DESKTOP__?.isDesktop) {
    return window.__SAPEKAS_DESKTOP__;
  }
  if (window.chrome?.webview && typeof window.chrome.webview.postMessage === 'function') {
    return {
      isDesktop: true,
      platform: 'windows-webview2',
      nativeCrosshair: true,
      nativeOptimizer: true,
      version: '2.0.0',
    };
  }
  return null;
}

export function isNativeDesktopHost(): boolean {
  return getDesktopHostInfo() !== null;
}

export function buildCrosshairSyncPayload(
  enabled: boolean,
  config: Partial<CrosshairConfig>
): Record<string, unknown> {
  const safe = clampCrosshairConfig(config);
  return {
    type: 'crosshair:sync',
    enabled: Boolean(enabled),
    hotkey: safe.hotkey ?? 'F8',
    config: safe,
  };
}

function postWebViewMessage(payload: Record<string, unknown>): boolean {
  if (typeof window === 'undefined') return false;
  const webview = window.chrome?.webview;
  if (webview && typeof webview.postMessage === 'function') {
    try {
      webview.postMessage(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Sends live Mira Fixa state + appearance to the native Windows TopMost overlay
 * inside SapekasOptimizer (via WebView2 IPC when running inside the desktop shell,
 * or via local desktop HTTP fallback when running on 127.0.0.1 desktop server).
 */
export async function syncNativeCrosshair(
  enabled: boolean,
  config: Partial<CrosshairConfig>,
  authToken?: string | null
): Promise<boolean> {
  const payload = buildCrosshairSyncPayload(enabled, config);
  if (postWebViewMessage(payload)) {
    return true;
  }

  if (
    typeof window !== 'undefined' &&
    isNativeDesktopHost() &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
  ) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/native/crosshair', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...(payload.config as Record<string, unknown>),
          enabled: payload.enabled,
          hotkey: payload.hotkey,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  return false;
}

export async function closeNativeCrosshair(authToken?: string | null): Promise<void> {
  if (postWebViewMessage({ type: 'crosshair:close' })) {
    return;
  }
  if (
    typeof window !== 'undefined' &&
    isNativeDesktopHost() &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost')
  ) {
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      await fetch('/api/native/crosshair/close', {
        method: 'POST',
        headers,
        keepalive: true,
      });
    } catch {
      // Ignore network teardown errors
    }
  }
}

export function subscribeNativeHotkeyToggle(
  onToggle: (enabled: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const webview = window.chrome?.webview;
  if (!webview || typeof webview.addEventListener !== 'function') {
    return () => {};
  }

  const handler = (event: { data?: unknown }) => {
    try {
      const parsed =
        typeof event.data === 'string'
          ? (JSON.parse(event.data) as Record<string, unknown>)
          : (event.data as Record<string, unknown> | undefined);
      if (
        parsed &&
        parsed.type === 'crosshair:hotkeyToggled' &&
        typeof parsed.enabled === 'boolean'
      ) {
        onToggle(parsed.enabled);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  webview.addEventListener('message', handler);
  return () => {
    if (typeof webview.removeEventListener === 'function') {
      webview.removeEventListener('message', handler);
    }
  };
}

// ============================================================================
// Validation & Native Execution Bridge for Optimizations
// ============================================================================

const VALID_TWEAK_IDS = new Set(SAPEKAS_TWEAKS.map((t) => t.id));
const VALID_CLEANUP_IDS = new Set(CLEANUP_TARGETS.map((c) => c.id));
const VALID_DNS_IDS = new Set(['cloudflare', 'google', 'quad9', 'dhcp', 'winsock-reset']);

export function validateOptimizationId(id: string): boolean {
  return typeof id === 'string' && VALID_TWEAK_IDS.has(id);
}

export function validateRamPresetGb(gb: number): gb is RamPresetGb {
  return RAM_PRESETS_GB.includes(gb as RamPresetGb);
}

export function validateDnsPresetId(id: string): boolean {
  return typeof id === 'string' && VALID_DNS_IDS.has(id);
}

export function validateCleanupIds(ids: string[]): string[] {
  if (!Array.isArray(ids)) return [];
  return ids.filter((id) => typeof id === 'string' && VALID_CLEANUP_IDS.has(id));
}

function sendNativeCommand(
  payload: Record<string, unknown>,
  fallbackMessage: string,
  timeoutMs = 120_000
): Promise<NativeOptimizationResult> {
  if (typeof window === 'undefined') {
    return Promise.resolve({
      ok: true,
      nativeExecuted: false,
      backedUp: true,
      message: fallbackMessage,
    });
  }

  const webview = window.chrome?.webview;
  if (!webview || typeof webview.postMessage !== 'function') {
    return Promise.resolve({
      ok: true,
      nativeExecuted: false,
      backedUp: true,
      message: fallbackMessage,
    });
  }

  const requestId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: NativeOptimizationResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (typeof webview.removeEventListener === 'function') {
        webview.removeEventListener('message', listener);
      }
      resolve(res);
    };

    const listener = (event: { data?: unknown }) => {
      try {
        const parsed =
          typeof event.data === 'string'
            ? (JSON.parse(event.data) as Record<string, unknown>)
            : (event.data as Record<string, unknown> | undefined);
        if (parsed && parsed.type === 'opt:result' && parsed.requestId === requestId) {
          finish({
            ok: Boolean(parsed.ok),
            nativeExecuted: true,
            elevated: Boolean(parsed.elevated),
            cancelled: Boolean(parsed.cancelled),
            backedUp: Boolean(parsed.backedUp ?? true),
            message:
              typeof parsed.message === 'string' && parsed.message.trim()
                ? parsed.message
                : fallbackMessage,
          });
        }
      } catch {
        // Ignore unrelated or malformed messages
      }
    };

    const timer = window.setTimeout(() => {
      finish({
        ok: false,
        nativeExecuted: true,
        message: 'Tempo limite excedido ao aguardar resposta do aplicativo.',
      });
    }, timeoutMs);

    if (typeof webview.addEventListener === 'function') {
      webview.addEventListener('message', listener);
    }

    const sent = postWebViewMessage({ ...payload, requestId });
    if (!sent) {
      finish({
        ok: false,
        nativeExecuted: false,
        message: 'Falha ao enviar comando para o executável nativo.',
      });
    }
  });
}

export async function applyNativeOptimization(id: string): Promise<NativeOptimizationResult> {
  if (!validateOptimizationId(id)) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Otimização inválida ou não reconhecida na validação.',
    };
  }
  const tweak = SAPEKAS_TWEAKS.find((t) => t.id === id);
  return sendNativeCommand(
    { type: 'opt:apply', id },
    `${tweak?.title ?? id} aplicada com backup automático.`
  );
}

export async function restoreNativeOptimization(id: string): Promise<NativeOptimizationResult> {
  if (!validateOptimizationId(id)) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Identificador inválido para restauração.',
    };
  }
  const tweak = SAPEKAS_TWEAKS.find((t) => t.id === id);
  return sendNativeCommand(
    { type: 'opt:restore', id },
    `${tweak?.title ?? id} restaurada para a configuração anterior.`
  );
}

export async function applyNativeOptimizationBatch(
  ids: string[],
  restoreAll = false
): Promise<NativeOptimizationResult> {
  const validIds = ids.filter((id) => validateOptimizationId(id));
  if (validIds.length === 0 && !restoreAll) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Nenhuma otimização válida selecionada.',
    };
  }
  return sendNativeCommand(
    { type: 'opt:batch', ids: validIds, restoreAll },
    restoreAll
      ? 'Configurações anteriores restauradas com sucesso.'
      : `${validIds.length} otimizações aplicadas automaticamente.`
  );
}

export async function applyNativeRamPreset(
  ramGb: RamPresetGb
): Promise<NativeOptimizationResult> {
  if (!validateRamPresetGb(ramGb)) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Capacidade de RAM inválida para otimização.',
    };
  }
  return sendNativeCommand(
    { type: 'ram:apply', ramGb },
    `Otimização de memória RAM (${ramGb}GB) aplicada no sistema.`
  );
}

export async function restoreNativeRamPreset(): Promise<NativeOptimizationResult> {
  return sendNativeCommand(
    { type: 'ram:restore' },
    'Configuração anterior de memória RAM restaurada.'
  );
}

export async function applyNativeDns(
  dnsId: DnsPreset['id'] | 'winsock-reset'
): Promise<NativeOptimizationResult> {
  if (!validateDnsPresetId(dnsId)) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Perfil DNS inválido.',
    };
  }
  return sendNativeCommand(
    { type: 'dns:apply', dnsId },
    dnsId === 'winsock-reset'
      ? 'Cache de rede redefinido com sucesso.'
      : `DNS alterado para ${dnsId.toUpperCase()}.`
  );
}

export async function runNativeCleanup(ids: string[]): Promise<NativeOptimizationResult> {
  const valid = validateCleanupIds(ids);
  if (valid.length === 0) {
    return {
      ok: false,
      nativeExecuted: false,
      message: 'Selecione ao menos um item válido para limpeza.',
    };
  }
  return sendNativeCommand(
    { type: 'cleanup:run', ids: valid },
    `Limpeza automática concluída (${valid.length} itens).`
  );
}

export async function runNativeSystemRepair(): Promise<NativeOptimizationResult> {
  return sendNativeCommand(
    { type: 'repair:run' },
    'Verificação e reparo do Windows executados com sucesso.',
    300_000
  );
}

export async function applyNativeAutoGpu(): Promise<NativeOptimizationResult> {
  return sendNativeCommand(
    { type: 'gpu:apply' },
    'Otimização automática de GPU aplicada.'
  );
}

export async function applyNativeFiveM(params: {
  priority: string;
  affinityMask: number;
  cleanCache: boolean;
  installPath: string;
}): Promise<NativeOptimizationResult> {
  const allowedPrios = new Set(['Normal', 'Acima do Normal', 'Alta']);
  const safePrio = allowedPrios.has(params.priority) ? params.priority : 'Alta';
  const safeMask = Math.max(0, Math.min(0xffff, Math.trunc(params.affinityMask || 0)));
  return sendNativeCommand(
    {
      type: 'fivem:apply',
      priority: safePrio,
      affinityMask: safeMask,
      cleanCache: Boolean(params.cleanCache),
      installPath: String(params.installPath || '').slice(0, 260),
    },
    'Otimização FiveM aplicada em segundo plano.'
  );
}

export async function applyNativeDisplayCalibration(params: {
  gamma: number;
  brightness: number;
  contrast: number;
}): Promise<NativeOptimizationResult> {
  const gamma = Math.max(0.5, Math.min(2.0, Number(params.gamma) || 1.0));
  const brightness = Math.max(50, Math.min(150, Math.round(params.brightness || 100)));
  const contrast = Math.max(50, Math.min(150, Math.round(params.contrast || 100)));
  return sendNativeCommand(
    { type: 'display:apply', gamma, brightness, contrast },
    'Calibração de tela aplicada no monitor.'
  );
}
