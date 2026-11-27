export type LicensePlan = 'semanal' | 'mensal' | 'trimestral' | 'lifetime';
export type LicenseKeyStatus = 'available' | 'active' | 'revoked' | 'expired';

export interface LicenseKeyRecord {
  code: string;
  plan: LicensePlan;
  status: LicenseKeyStatus;
  createdAt: string;
  expiresAt: string | null;
  boundHwid: string | null;
  activatedBy: string | null;
  activatedAt: string | null;
  note: string;
}

export interface ActiveSession {
  id: string;
  username: string;
  role: 'admin' | 'member';
  plan: LicensePlan;
  keyMasked: string;
  expiresAt: string | null;
  hwid: string;
  loggedInAt: string;
}

export interface AuthStatusResponse {
  needsAdminSetup: boolean;
  envAdminKeyConfigured: boolean;
  backendOnline?: boolean;
}

export const PLAN_LABELS: Record<LicensePlan, string> = {
  semanal: 'Semanal (7 dias)',
  mensal: 'Mensal (30 dias)',
  trimestral: 'Trimestral (90 dias)',
  lifetime: 'Lifetime VIP',
};

function deterministicHashHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0')
  );
}

export function normalizeKeyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

export function maskLicenseKey(code: string | null): string {
  if (!code) return 'ADMIN-MASTER';
  const clean = normalizeKeyCode(code);
  if (clean.length <= 10) return clean;
  return `${clean.slice(0, 8)}••••${clean.slice(-4)}`;
}

export function generateDeviceHwid(seed = 'SPK-WIN11-LOCAL'): string {
  const hash = deterministicHashHex(`hwid::${seed}`).toUpperCase();
  return `HWID-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
}

export function formatLicenseDate(iso: string | null): string {
  if (!iso) return 'Sem expiração (Vitalícia)';
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function buildDiscordDeliveryMessage(
  key: LicenseKeyRecord,
  panelUrl?: string
): string {
  const lines = [
    'Sapekas Optimizer — Sua License Key foi liberada!',
    `Key: ${key.code}`,
    `Plano: ${PLAN_LABELS[key.plan]}`,
    `Validade: ${formatLicenseDate(key.expiresAt)}`,
  ];
  if (panelUrl && panelUrl.trim()) {
    lines.push(`Acesso ao Painel: ${panelUrl.trim()}`);
  }
  lines.push(
    'Como acessar: abra o SapekasOptimizer.exe, cole sua License Key e clique em Entrar.'
  );
  return lines.join('\n');
}

async function apiJson<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string | null;
    body?: Record<string, unknown>;
  } = {}
): Promise<
  | { ok: true; data: T }
  | { ok: false; error: string; status: number; offline?: boolean }
> {
  try {
    const headers: Record<string, string> = {};
    if (options.body) {
      headers['Content-Type'] = 'application/json';
    }
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }

    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const offline =
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504 ||
        Boolean(payload.offline);
      return {
        ok: false,
        status: res.status,
        offline,
        error:
          typeof payload.error === 'string'
            ? payload.error
            : offline
            ? 'Servidor online temporariamente indisponível. Tente novamente em instantes.'
            : 'Não foi possível concluir a solicitação.',
      };
    }
    return { ok: true, data: payload as T };
  } catch {
    return {
      ok: false,
      status: 0,
      offline: true,
      error: 'Servidor online temporariamente indisponível. Verifique sua conexão com a internet.',
    };
  }
}

export async function checkBackendHealth(): Promise<boolean> {
  const res = await apiJson<{ ok: boolean; backendOnline?: boolean }>('/api/health');
  return res.ok && Boolean(res.data.ok);
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const res = await apiJson<AuthStatusResponse>('/api/auth/status');
  if (res.ok) {
    return {
      needsAdminSetup: Boolean(res.data.needsAdminSetup),
      envAdminKeyConfigured: Boolean(res.data.envAdminKeyConfigured),
      backendOnline: res.data.backendOnline !== false,
    };
  }
  return {
    needsAdminSetup: false,
    envAdminKeyConfigured: false,
    backendOnline: false,
  };
}

export async function apiBootstrapAdmin(input: {
  username: string;
  password: string;
  hwid: string;
}): Promise<
  | { ok: true; token: string; user: ActiveSession }
  | { ok: false; error: string; offline?: boolean }
> {
  const res = await apiJson<{ token: string; user: ActiveSession }>(
    '/api/auth/bootstrap-admin',
    { method: 'POST', body: input }
  );
  if (!res.ok) return { ok: false, error: res.error, offline: res.offline };
  return { ok: true, token: res.data.token, user: res.data.user };
}

export async function apiClaimAdminWithKey(input: {
  adminKey: string;
  username: string;
  password: string;
  hwid: string;
}): Promise<
  | { ok: true; token: string; user: ActiveSession }
  | { ok: false; error: string; offline?: boolean }
> {
  const res = await apiJson<{ token: string; user: ActiveSession }>(
    '/api/auth/admin-key-claim',
    { method: 'POST', body: input }
  );
  if (!res.ok) return { ok: false, error: res.error, offline: res.offline };
  return { ok: true, token: res.data.token, user: res.data.user };
}

export async function apiActivateWithKey(input: {
  keyCode: string;
  username: string;
  password: string;
  hwid: string;
}): Promise<
  | { ok: true; token: string; user: ActiveSession }
  | { ok: false; error: string; offline?: boolean }
> {
  const res = await apiJson<{ token: string; user: ActiveSession }>(
    '/api/auth/activate',
    { method: 'POST', body: input }
  );
  if (!res.ok) return { ok: false, error: res.error, offline: res.offline };
  return { ok: true, token: res.data.token, user: res.data.user };
}

export async function apiLoginWithPassword(input: {
  username: string;
  password: string;
  hwid: string;
}): Promise<
  | { ok: true; token: string; user: ActiveSession }
  | { ok: false; error: string; offline?: boolean }
> {
  const res = await apiJson<{ token: string; user: ActiveSession }>(
    '/api/auth/login',
    { method: 'POST', body: input }
  );
  if (!res.ok) return { ok: false, error: res.error, offline: res.offline };
  return { ok: true, token: res.data.token, user: res.data.user };
}

export async function apiLoginWithKeyOnly(input: {
  keyCode: string;
  hwid: string;
}): Promise<
  | { ok: true; token: string; user: ActiveSession }
  | { ok: false; error: string; offline?: boolean }
> {
  const res = await apiJson<{ token: string; user: ActiveSession }>(
    '/api/auth/key-login',
    { method: 'POST', body: input }
  );
  if (!res.ok) return { ok: false, error: res.error, offline: res.offline };
  return { ok: true, token: res.data.token, user: res.data.user };
}

export async function apiLogout(token: string | null): Promise<void> {
  if (!token) return;
  await apiJson('/api/auth/logout', { method: 'POST', token });
}

export async function apiListKeys(
  token: string
): Promise<{ ok: true; keys: LicenseKeyRecord[] } | { ok: false; error: string }> {
  const res = await apiJson<{ keys: LicenseKeyRecord[] }>('/api/keys', {
    method: 'GET',
    token,
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, keys: res.data.keys };
}

export async function apiGenerateKeys(
  token: string,
  params: { plan: LicensePlan; quantity: number; note: string }
): Promise<
  | { ok: true; createdKeys: LicenseKeyRecord[]; keys: LicenseKeyRecord[] }
  | { ok: false; error: string }
> {
  const res = await apiJson<{
    createdKeys: LicenseKeyRecord[];
    keys: LicenseKeyRecord[];
  }>('/api/keys/generate', {
    method: 'POST',
    token,
    body: params,
  });
  if (!res.ok) return { ok: false, error: res.error };
  return {
    ok: true,
    createdKeys: res.data.createdKeys,
    keys: res.data.keys,
  };
}

export async function apiToggleRevokeKey(
  token: string,
  code: string
): Promise<{ ok: true; keys: LicenseKeyRecord[] } | { ok: false; error: string }> {
  const res = await apiJson<{ keys: LicenseKeyRecord[] }>('/api/keys/revoke', {
    method: 'POST',
    token,
    body: { code },
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, keys: res.data.keys };
}

export async function apiResetKeyHwid(
  token: string,
  code: string
): Promise<{ ok: true; keys: LicenseKeyRecord[] } | { ok: false; error: string }> {
  const res = await apiJson<{ keys: LicenseKeyRecord[] }>('/api/keys/reset-hwid', {
    method: 'POST',
    token,
    body: { code },
  });
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, keys: res.data.keys };
}
