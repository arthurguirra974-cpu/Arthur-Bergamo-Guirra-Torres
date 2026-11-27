import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
  WifiOff,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { AuthStatusResponse } from '../../utils/licenseAuth';
import { isNativeDesktopHost } from '../../utils/nativeDesktopBridge';

type BrowserAdminMode = 'admin-login' | 'setup-admin' | 'admin-key';

interface LoginGateProps {
  authStatus: AuthStatusResponse;
  statusLoading: boolean;
  onRetryStatus?: () => void;
  onLoginWithKeyOnly: (input: {
    keyCode: string;
  }) => Promise<{ ok: boolean; error?: string; offline?: boolean }>;
  onLogin: (input: {
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; offline?: boolean }>;
  onBootstrapAdmin: (input: {
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onClaimAdminWithKey: (input: {
    adminKey: string;
    username: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function LoginGate({
  authStatus,
  statusLoading,
  onRetryStatus,
  onLoginWithKeyOnly,
  onLogin,
  onBootstrapAdmin,
  onClaimAdminWithKey,
}: LoginGateProps) {
  const isDesktop = isNativeDesktopHost();

  const [browserMode, setBrowserMode] = useState<BrowserAdminMode>(() =>
    authStatus.needsAdminSetup ? 'setup-admin' : 'admin-login'
  );
  const [keyCode, setKeyCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mascotErr, setMascotErr] = useState(false);

  useEffect(() => {
    if (isDesktop || statusLoading) return;
    setBrowserMode((prev) => {
      if (authStatus.needsAdminSetup) return 'setup-admin';
      return prev === 'setup-admin' ? 'admin-login' : prev;
    });
  }, [isDesktop, statusLoading, authStatus.needsAdminSetup]);

  const switchBrowserMode = (next: BrowserAdminMode) => {
    setBrowserMode(next);
    setError(null);
    setPassword('');
    setConfirmPassword('');
    if (next === 'admin-key') {
      setKeyCode('');
    }
  };

  const handleDesktopKeySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!keyCode.trim()) {
      setError('Digite sua License Key para entrar.');
      return;
    }
    setBusy(true);
    const res = await onLoginWithKeyOnly({ keyCode: keyCode.trim() });
    setBusy(false);
    if (!res.ok) setError(res.error ?? 'License Key inválida.');
  };

  const handleBrowserAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    if (browserMode === 'admin-login') {
      if (!username.trim() || !password) {
        setError('Preencha usuário e senha do administrador.');
        return;
      }
      setBusy(true);
      const res = await onLogin({ username: username.trim(), password });
      setBusy(false);
      if (!res.ok) setError(res.error ?? 'Usuário ou senha inválidos.');
      return;
    }

    if (browserMode === 'setup-admin') {
      if (!username.trim()) {
        setError('Escolha o usuário do administrador.');
        return;
      }
      if (password.length < 6) {
        setError('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('As senhas digitadas não conferem.');
        return;
      }
      setBusy(true);
      const res = await onBootstrapAdmin({ username: username.trim(), password });
      setBusy(false);
      if (!res.ok) setError(res.error ?? 'Não foi possível criar o administrador.');
      return;
    }

    if (browserMode === 'admin-key') {
      if (!keyCode.trim() || !username.trim() || password.length < 6) {
        setError('Preencha a Master Key, usuário e senha (mín. 6 caracteres).');
        return;
      }
      setBusy(true);
      const res = await onClaimAdminWithKey({
        adminKey: keyCode.trim(),
        username: username.trim(),
        password,
      });
      setBusy(false);
      if (!res.ok) setError(res.error ?? 'Master Key inválida.');
    }
  };

  // SapekasOptimizer.exe (Desktop Host): ONLY clean License Key prompt, zero Admin UI
  if (isDesktop) {
    return (
      <div className="min-h-screen w-full bg-[#090512] text-white flex items-center justify-center p-4">
        <div className="anim-view-enter w-full max-w-[420px] rounded-[26px] border border-[#341c5c] bg-[#110820] p-7 shadow-2xl">
          <div className="flex flex-col items-center text-center">
            {!mascotErr ? (
              <img
                src="/spk-mascot.png"
                alt="Sapekas Optimizer"
                referrerPolicy="no-referrer"
                onError={() => setMascotErr(true)}
                className="h-16 w-16 rounded-2xl border border-[#5c31a6] bg-[#170b2b] object-cover shadow-lg shadow-[#8b2cf5]/20"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#5c31a6] bg-[#170b2b] text-[#c084fc]">
                <KeyRound className="h-7 w-7" aria-hidden="true" />
              </div>
            )}

            <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white">
              Sapekas Optimizer
            </h1>
            <p className="mt-1 text-xs text-[#bcaad9]">
              Cole sua License Key abaixo para liberar o acesso.
            </p>
          </div>

          <form onSubmit={handleDesktopKeySubmit} className="mt-6 space-y-4" noValidate>
            {authStatus.backendOnline === false && (
              <div
                role="status"
                className="rounded-2xl border border-amber-500/40 bg-amber-950/40 px-4 py-3 text-xs leading-relaxed text-amber-200 space-y-2"
              >
                <div className="flex items-start gap-2">
                  <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    Servidor online temporariamente indisponível. O painel abriu normalmente, mas validar sua License Key exige conexão com o servidor.
                  </span>
                </div>
                {onRetryStatus && (
                  <button
                    type="button"
                    onClick={onRetryStatus}
                    disabled={statusLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-900/40 px-3 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/60 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${statusLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>{statusLoading ? 'Verificando…' : 'Tentar reconectar'}</span>
                  </button>
                )}
              </div>
            )}

            <div>
              <label htmlFor="spk-license-key" className="sr-only">
                License Key
              </label>
              <div className="relative">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c87c4]"
                  aria-hidden="true"
                />
                <input
                  id="spk-license-key"
                  type="text"
                  value={keyCode}
                  onChange={(e) => {
                    setKeyCode(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="SPK-30D-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  autoFocus
                  className="h-12 w-full rounded-2xl border border-[#341c5c] bg-[#0b0516] pl-10 pr-4 font-mono text-sm tracking-wider text-white placeholder:text-[#6d5991] focus:border-[#a855f7] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs leading-relaxed text-rose-200"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy || statusLoading}
              className="sapekas-btn-primary h-12 w-full rounded-2xl text-sm font-semibold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
            >
              {busy ? 'Validando…' : 'Entrar'}
            </button>
          </form>

          <div className="mt-5 flex items-center justify-center border-t border-[#261542] pt-4 text-[11px] text-[#8470a8]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
              <span>Validação Online · HWID Protegido</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Web Browser: Admin-only Management Gate (zero client key login)
  return (
    <div className="min-h-screen w-full bg-[#090512] text-white flex items-center justify-center p-4">
      <div className="anim-view-enter w-full max-w-[420px] rounded-[26px] border border-[#341c5c] bg-[#110820] p-7 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          {!mascotErr ? (
            <img
              src="/spk-mascot.png"
              alt="Sapekas Optimizer"
              referrerPolicy="no-referrer"
              onError={() => setMascotErr(true)}
              className="h-16 w-16 rounded-2xl border border-[#5c31a6] bg-[#170b2b] object-cover shadow-lg shadow-[#8b2cf5]/20"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#5c31a6] bg-[#170b2b] text-[#c084fc]">
              <ShieldCheck className="h-7 w-7" aria-hidden="true" />
            </div>
          )}

          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-white">
            {browserMode === 'admin-login' && 'Painel Admin'}
            {browserMode === 'setup-admin' && 'Configurar Admin'}
            {browserMode === 'admin-key' && 'Master Key Admin'}
          </h1>
          <p className="mt-1 text-xs text-[#bcaad9]">
            {browserMode === 'admin-login' &&
              'Acesso exclusivo do administrador · Sapekas Optimizer'}
            {browserMode === 'setup-admin' &&
              'Crie a conta do dono para gerenciar keys e baixar o .exe.'}
            {browserMode === 'admin-key' && 'Valide a Master Key do servidor.'}
          </p>
        </div>

        <form onSubmit={handleBrowserAdminSubmit} className="mt-6 space-y-4" noValidate>
          {browserMode === 'admin-key' && (
            <div>
              <label
                htmlFor="spk-master-key"
                className="block text-xs font-medium text-[#d8b4fe]"
              >
                Master Key do Servidor
              </label>
              <div className="relative mt-1.5">
                <KeyRound
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c87c4]"
                  aria-hidden="true"
                />
                <input
                  id="spk-master-key"
                  type="text"
                  value={keyCode}
                  onChange={(e) => {
                    setKeyCode(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="SAPEKAS_ADMIN_KEY"
                  autoComplete="off"
                  className="h-11 w-full rounded-2xl border border-[#341c5c] bg-[#0b0516] pl-10 pr-4 font-mono text-xs text-white placeholder:text-[#6d5991] focus:border-[#a855f7] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="spk-username"
              className="block text-xs font-medium text-[#d8b4fe]"
            >
              Usuário
            </label>
            <div className="relative mt-1.5">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c87c4]"
                aria-hidden="true"
              />
              <input
                id="spk-username"
                type="text"
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Usuário admin"
                autoComplete="username"
                autoFocus
                className="h-11 w-full rounded-2xl border border-[#341c5c] bg-[#0b0516] pl-10 pr-4 text-sm text-white placeholder:text-[#6d5991] focus:border-[#a855f7] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="spk-password"
              className="block text-xs font-medium text-[#d8b4fe]"
            >
              Senha
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c87c4]"
                aria-hidden="true"
              />
              <input
                id="spk-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Digite sua senha"
                autoComplete={
                  browserMode === 'admin-login' ? 'current-password' : 'new-password'
                }
                className="h-11 w-full rounded-2xl border border-[#341c5c] bg-[#0b0516] pl-10 pr-11 text-sm text-white placeholder:text-[#6d5991] focus:border-[#a855f7] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#9c87c4] hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {browserMode === 'setup-admin' && (
            <div>
              <label
                htmlFor="spk-confirm-password"
                className="block text-xs font-medium text-[#d8b4fe]"
              >
                Confirmar senha
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9c87c4]"
                  aria-hidden="true"
                />
                <input
                  id="spk-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Repita a senha"
                  autoComplete="new-password"
                  className="h-11 w-full rounded-2xl border border-[#341c5c] bg-[#0b0516] pl-10 pr-4 text-sm text-white placeholder:text-[#6d5991] focus:border-[#a855f7] focus:outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs leading-relaxed text-rose-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || statusLoading}
            className="sapekas-btn-primary h-12 w-full rounded-2xl text-sm font-semibold disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c084fc]"
          >
            {busy
              ? 'Validando…'
              : browserMode === 'admin-login'
              ? 'Entrar como Admin'
              : browserMode === 'setup-admin'
              ? 'Criar Admin e Entrar'
              : 'Validar Master Key'}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-[#261542] pt-4 text-[11px] text-[#8470a8]">
          {browserMode === 'admin-key' ? (
            <button
              type="button"
              onClick={() =>
                switchBrowserMode(
                  authStatus.needsAdminSetup ? 'setup-admin' : 'admin-login'
                )
              }
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>Voltar ao Login Admin</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
              <span>Painel Web Exclusivo Admin</span>
            </span>
          )}

          {authStatus.envAdminKeyConfigured && browserMode !== 'admin-key' ? (
            <button
              type="button"
              onClick={() => switchBrowserMode('admin-key')}
              className="text-[#c084fc] hover:text-white transition-colors"
            >
              Master Key
            </button>
          ) : (
            <span>Clientes usam o .EXE</span>
          )}
        </div>
      </div>
    </div>
  );
}
