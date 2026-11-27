import {
  Ban,
  Check,
  Copy,
  Download,
  KeyRound,
  Laptop,
  LogOut,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  buildClientInstallerBat,
  buildExeBuilderBat,
  sanitizePanelUrl,
} from '../../utils/clientDistribution';
import {
  buildDiscordDeliveryMessage,
  formatLicenseDate,
  PLAN_LABELS,
  type ActiveSession,
  type LicenseKeyRecord,
  type LicensePlan,
} from '../../utils/licenseAuth';
import { downloadTextFile } from '../../utils/sapekas';

interface AccountKeysViewProps {
  session: ActiveSession;
  authToken: string | null;
  keys: LicenseKeyRecord[];
  loadingKeys: boolean;
  onRefreshKeys: () => Promise<void>;
  onGenerateKeys: (params: {
    plan: LicensePlan;
    quantity: number;
    note: string;
  }) => Promise<LicenseKeyRecord[]>;
  onToggleRevokeKey: (code: string) => Promise<void>;
  onResetKeyHwid: (code: string) => Promise<void>;
  onLogout: () => void;
}

export function AccountKeysView({
  session,
  authToken,
  keys,
  loadingKeys,
  onRefreshKeys,
  onGenerateKeys,
  onToggleRevokeKey,
  onResetKeyHwid,
  onLogout,
}: AccountKeysViewProps) {
  const [plan, setPlan] = useState<LicensePlan>('mensal');
  const [quantity, setQuantity] = useState<number>(1);
  const [note, setNote] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'active' | 'revoked'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastBatch, setLastBatch] = useState<LicenseKeyRecord[]>([]);
  const [generating, setGenerating] = useState(false);
  const [mascotErr, setMascotErr] = useState(false);
  const [publicUrl, setPublicUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
  );
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const isAdmin = session.role === 'admin';
  const normalizedUrl = sanitizePanelUrl(publicUrl);

  const [downloadingExe, setDownloadingExe] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const handleDownloadDesktopZip = async () => {
    if (downloadingZip) return;
    setDownloadingZip(true);
    try {
      const endpoint = `/api/download/sapekas-desktop.zip?url=${encodeURIComponent(normalizedUrl)}`;
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(endpoint, { headers });
      if (!res.ok) throw new Error('Falha ao gerar pacote Desktop .zip');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'SapekasOptimizer-Desktop.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setDownloadNotice(
        'SapekasOptimizer-Desktop.zip baixado! Contém o código-fonte C++ completo do aplicativo WebView2.'
      );
    } catch {
      setDownloadNotice('Não foi possível baixar o código-fonte (.zip) agora. Tente novamente.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadDirectExe = async () => {
    if (downloadingExe) return;
    setDownloadingExe(true);
    try {
      const endpoint = `/api/download/sapekas-optimizer.exe?url=${encodeURIComponent(normalizedUrl)}`;
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(endpoint, { headers });
      if (!res.ok) throw new Error('Falha ao gerar executável');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'SapekasOptimizer.exe';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      setDownloadNotice(
        'SapekasOptimizer.exe baixado! Envie este único arquivo ao cliente: ele abre em janela própria (WebView2, zero Chrome/Edge), aplica otimizações em segundo plano com UAC automático e inclui Mira Fixa nativa.'
      );
    } catch {
      const bat = buildExeBuilderBat(normalizedUrl);
      downloadTextFile(bat, 'Gerar-SapekasOptimizer-EXE.bat');
      setDownloadNotice(
        'Fallback: Gerar-SapekasOptimizer-EXE.bat baixado. Dê duplo clique no Windows para gerar o .exe.'
      );
    } finally {
      setDownloadingExe(false);
    }
  };

  const handleDownloadClientInstaller = () => {
    const bat = buildClientInstallerBat(normalizedUrl);
    downloadTextFile(bat, 'SapekasOptimizer-Instalador.bat');
    setDownloadNotice(
      'SapekasOptimizer-Instalador.bat baixado! Envie direto para o cliente no Discord: ele cria o atalho com ícone do mascote na Área de Trabalho e abre o app em janela própria.'
    );
  };

  const filteredKeys = useMemo(() => {
    if (statusFilter === 'all') return keys;
    return keys.filter((k) => k.status === statusFilter);
  }, [keys, statusFilter]);

  const counts = useMemo(
    () => ({
      total: keys.length,
      available: keys.filter((k) => k.status === 'available').length,
      active: keys.filter((k) => k.status === 'active').length,
      revoked: keys.filter((k) => k.status === 'revoked').length,
    }),
    [keys]
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (generating) return;
    setGenerating(true);
    const created = await onGenerateKeys({ plan, quantity, note });
    setGenerating(false);
    if (created.length > 0) {
      setLastBatch(created);
      setNote('');
    }
  };

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleExportKeys = () => {
    const lines = [
      `Sapekas Optimizer — Lista de License Keys (${new Date().toLocaleString('pt-BR')})`,
      '====================================================================',
      ...keys.map(
        (k) =>
          `${k.code} | ${PLAN_LABELS[k.plan]} | Validade: ${formatLicenseDate(k.expiresAt)} | Status: ${k.status.toUpperCase()} | Usuario: ${k.activatedBy ?? '-'} | Obs: ${k.note}`
      ),
    ];
    downloadTextFile(lines.join('\n'), 'sapekas-license-keys.txt');
  };

  return (
    <div className="space-y-6">
      {/* Account & License Hero */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {!mascotErr && (
            <img
              src="/spk-mascot.png"
              alt="Mascote Sapekas"
              referrerPolicy="no-referrer"
              onError={() => setMascotErr(true)}
              className="sapekas-mascot-blend h-16 w-16 shrink-0 object-contain"
            />
          )}
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c084fc]">
              {isAdmin ? 'Sapekas · Painel do Dono (Admin)' : 'Sapekas · Minha Conta & Licença'}
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              {session.username}
            </h1>
            <p className="mt-1 text-xs text-[#bcaad9]">
              Conta autenticada no servidor ·{' '}
              <span className="text-[#4ade80] font-semibold">Licença ativa</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-900/50 whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sair da Conta</span>
        </button>
      </section>

      {/* 4-Column License Summary Strip */}
      <section
        aria-label="Resumo da conta e licença"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Usuário
          </div>
          <div className="mt-1.5 font-display text-lg font-bold text-[var(--text-primary)] truncate">
            {session.username}
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Plano
          </div>
          <div className="mt-1.5 font-display text-lg font-bold text-[var(--text-primary)]">
            {PLAN_LABELS[session.plan]}
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Key vinculada
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold text-[var(--accent-soft)]">
            {session.keyMasked}
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
            Validade
          </div>
          <div className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
            {formatLicenseDate(session.expiresAt)}
          </div>
        </div>
      </section>

      {/* Owner-Only Client Executable & Installer Distribution Panel */}
      {isAdmin && (
        <section
          aria-label="Executável e Instalador para Clientes"
          className="sapekas-surface rounded-[24px] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-soft)]">
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Distribuição · App para Clientes</span>
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                Aplicativo Único (.exe) para enviar aos Clientes
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                Baixe diretamente o arquivo único <strong className="font-mono text-[var(--text-primary)]">SapekasOptimizer.exe</strong> (janela própria WebView2 sem Chrome/Edge, ícone roxo, motor de otimização integrado com UAC e Mira Fixa TopMost) para enviar aos clientes junto com a License Key.
              </p>
            </div>
          </div>

          <div className="sapekas-inset rounded-2xl p-4 space-y-3">
            <div>
              <label
                htmlFor="dist-public-url"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Endereço do Backend Online (embutido no executável sem nenhuma chave secreta)
              </label>
              <input
                id="dist-public-url"
                type="url"
                value={publicUrl}
                onChange={(e) => setPublicUrl(e.target.value)}
                placeholder="https://sapekas-backend.onrender.com"
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                O executável abre a interface embutida localmente e se conecta automaticamente a este endereço HTTPS para validar License Keys e HWID no servidor.
              </p>
              {normalizedUrl.includes('ais-dev-') && (
                <div className="mt-2 rounded-xl border border-amber-500/40 bg-amber-950/35 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                  <strong>Atenção:</strong> o endereço <code className="font-mono">ais-dev-*.run.app</code> é um preview privado do AI Studio (exige login do Google) e não aceita conexão direta do <code className="font-mono">.exe</code>. Publique o backend no <strong>Render / Railway / VPS</strong> (veja <code className="font-mono">DEPLOY.md</code>) e cole aqui a URL pública <code className="font-mono">https://...</code> antes de gerar o <code className="font-mono">SapekasOptimizer.exe</code>.
                </div>
              )}
              {(normalizedUrl.includes('localhost') || normalizedUrl.includes('127.0.0.1')) && (
                <div className="mt-2 rounded-xl border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-[11px] leading-relaxed text-amber-200/90">
                  <strong>Modo teste local:</strong> com <code className="font-mono">localhost</code>, o <code className="font-mono">.exe</code> só conecta enquanto <code className="font-mono">npm start</code> estiver rodando no mesmo computador. Para clientes, use a URL HTTPS do backend publicado.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <Laptop className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                    <span>1. SapekasOptimizer.exe (Arquivo Único)</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Executável portátil completo: abre imediatamente em <strong>janela própria WebView2 (zero navegador)</strong>, conecta-se ao backend online para validar a License Key sem guardar segredos no PC e inclui <strong>Mira Fixa TopMost</strong>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadDirectExe()}
                  disabled={downloadingExe}
                  className="sapekas-btn-primary inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {downloadingExe ? 'Gerando .EXE…' : 'Baixar SapekasOptimizer.exe'}
                  </span>
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <Package className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                    <span>2. Código-Fonte Desktop (.zip)</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Pacote completo com o código-fonte nativo C++ / C# WebView2 e recursos para recompilação local no Windows caso deseje personalizar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadDesktopZip()}
                  disabled={downloadingZip}
                  className="sapekas-btn-ghost inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                >
                  <Download className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                  <span>
                    {downloadingZip ? 'Empacotando .ZIP…' : 'Baixar Código-Fonte (.zip)'}
                  </span>
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <Download className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                    <span>3. Atalho Rápido (.bat)</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    Opção secundária para criar atalho na Área de Trabalho caso o cliente queira usar modo web em janela dedicada.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadClientInstaller}
                  className="sapekas-btn-ghost inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                  <span>Baixar Atalho (.bat)</span>
                </button>
              </div>
            </div>

            {downloadNotice && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
              >
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-ok)]" aria-hidden="true" />
                <span>{downloadNotice}</span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Owner-Only Key Generator & Distribution Panel */}
      {isAdmin ? (
        <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-soft)]">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gerador de Keys no Servidor</span>
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                Gerar Keys para Clientes
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Envie uma key assinada ao cliente — ele abre o <strong>SapekasOptimizer.exe</strong>, cola apenas a License Key e clica em <strong>Entrar</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onRefreshKeys()}
                disabled={loadingKeys}
                className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingKeys ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Atualizar</span>
              </button>
              <button
                type="button"
                onClick={handleExportKeys}
                disabled={keys.length === 0}
                className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Exportar (.txt)</span>
              </button>
            </div>
          </div>

          {/* 3-Step Quick Distribution Guide */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            <div className="sapekas-inset rounded-2xl p-3.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-soft)]">
                Passo 1
              </div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                Escolha o plano e gere
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Selecione Semanal (7d), Mensal (30d), Trimestral (90d) ou Lifetime VIP e gere 1 ou várias keys assinadas.
              </p>
            </div>
            <div className="sapekas-inset rounded-2xl p-3.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-soft)]">
                Passo 2
              </div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                Cliente entra direto pela Key
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Envie o <strong>SapekasOptimizer.exe</strong> e a key pelo Discord. No aplicativo ele vê apenas o campo da Key para entrar.
              </p>
            </div>
            <div className="sapekas-inset rounded-2xl p-3.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-soft)]">
                Passo 3
              </div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                Controle total e assinatura
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                Cada key possui assinatura criptográfica verificada pelo executável e vínculo de HWID.
              </p>
            </div>
          </div>

          {/* Create New Keys Form */}
          <form
            onSubmit={handleCreate}
            className="sapekas-inset grid grid-cols-1 gap-3 rounded-2xl p-4 md:grid-cols-12 md:items-end"
          >
            <div className="md:col-span-3">
              <label
                htmlFor="keygen-plan"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Plano da Key
              </label>
              <select
                id="keygen-plan"
                value={plan}
                onChange={(e) => setPlan(e.target.value as LicensePlan)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="semanal">Semanal (7 dias)</option>
                <option value="mensal">Mensal (30 dias)</option>
                <option value="trimestral">Trimestral (90 dias)</option>
                <option value="lifetime">Lifetime VIP</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="keygen-qty"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Quantidade
              </label>
              <select
                id="keygen-qty"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value={1}>1 key</option>
                <option value={3}>3 keys</option>
                <option value={5}>5 keys</option>
                <option value={10}>10 keys</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="keygen-note"
                className="block text-[11px] font-medium text-[var(--text-secondary)]"
              >
                Cliente / Observação (opcional)
              </label>
              <input
                id="keygen-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Cliente Discord #1204"
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={generating}
                className="sapekas-btn-primary inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {generating
                    ? 'Gerando…'
                    : quantity > 1
                    ? `Gerar ${quantity} Keys`
                    : 'Gerar Nova Key'}
                </span>
              </button>
            </div>
          </form>

          {/* Highlighted freshly generated key(s) */}
          {lastBatch.length > 0 && (
            <div
              role="status"
              data-testid="generated-keys-batch"
              className="space-y-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="h-4 w-4 text-[var(--status-ok)] shrink-0" aria-hidden="true" />
                  <span>
                    {lastBatch.length === 1
                      ? 'Key gerada e pronta para enviar:'
                      : `${lastBatch.length} keys geradas e prontas para enviar:`}
                  </span>
                </div>
                {lastBatch.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        lastBatch.map((k) => k.code).join('\n'),
                        'batch-all'
                      )
                    }
                    className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    {copiedId === 'batch-all' ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Todas copiadas</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar todas</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {lastBatch.map((k) => (
                  <div
                    key={k.code}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <span
                      data-testid="latest-generated-key"
                      className="font-mono font-semibold text-[var(--text-primary)]"
                    >
                      {k.code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyText(k.code, `new-${k.code}`)}
                        className="sapekas-btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      >
                        {copiedId === `new-${k.code}` ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>Copiada</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>Copiar Key</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            buildDiscordDeliveryMessage(k, normalizedUrl),
                            `msg-${k.code}`
                          )
                        }
                        className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium"
                      >
                        <MessageSquare className="h-3 w-3" aria-hidden="true" />
                        <span>
                          {copiedId === `msg-${k.code}` ? 'Msg copiada' : 'Copiar p/ Discord'}
                        </span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filter Tabs */}
          <div
            role="group"
            aria-label="Filtrar keys por status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                ['all', `Todas (${counts.total})`],
                ['available', `Disponíveis (${counts.available})`],
                ['active', `Ativadas (${counts.active})`],
                ['revoked', `Revogadas (${counts.revoked})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                aria-pressed={statusFilter === id}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  statusFilter === id ? 'sapekas-btn-primary' : 'sapekas-btn-ghost'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Keys Table */}
          {filteredKeys.length === 0 ? (
            <div className="sapekas-inset rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              Nenhuma License Key encontrada neste filtro. Clique em <strong>Gerar Nova Key</strong> acima para criar a primeira chave.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-2.5 pr-3 font-medium">License Key</th>
                    <th className="py-2.5 px-3 font-medium">Plano & Validade</th>
                    <th className="py-2.5 px-3 font-medium">Conta / HWID</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredKeys.map((k) => (
                    <tr key={k.code} className="hover:bg-[var(--bg-inset)]/60">
                      <td className="py-3 pr-3">
                        <div className="font-mono font-semibold text-[var(--text-primary)]">
                          {k.code}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {k.note}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[var(--text-primary)]">
                          {PLAN_LABELS[k.plan]}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          {formatLicenseDate(k.expiresAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {k.activatedBy ? (
                          <div>
                            <div className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                              <User className="h-3 w-3 text-[var(--accent-soft)]" aria-hidden="true" />
                              <span>{k.activatedBy}</span>
                            </div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              {k.boundHwid ?? 'HWID livre'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">Aguardando ativação</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-medium">
                        {k.status === 'available' && (
                          <span className="text-[var(--accent-soft)]">Pronta p/ envio</span>
                        )}
                        {k.status === 'active' && (
                          <span className="text-[var(--status-ok)]">Ativada</span>
                        )}
                        {k.status === 'revoked' && (
                          <span className="text-[var(--status-err)]">Revogada</span>
                        )}
                        {k.status === 'expired' && (
                          <span className="text-[var(--status-warn)]">Expirada</span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopyText(k.code, k.code)}
                            aria-label={`Copiar key ${k.code}`}
                            className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                          >
                            {copiedId === k.code ? (
                              <Check className="h-3 w-3 text-[var(--status-ok)]" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{copiedId === k.code ? 'Copiada' : 'Copiar'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                buildDiscordDeliveryMessage(k, normalizedUrl),
                                `disc-${k.code}`
                              )
                            }
                            aria-label={`Copiar mensagem Discord da key ${k.code}`}
                            className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                          >
                            <MessageSquare className="h-3 w-3" aria-hidden="true" />
                            <span>{copiedId === `disc-${k.code}` ? 'Ok' : 'Discord'}</span>
                          </button>

                          {k.boundHwid && (
                            <button
                              type="button"
                              onClick={() => void onResetKeyHwid(k.code)}
                              aria-label={`Resetar HWID da key ${k.code}`}
                              className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px]"
                            >
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              <span>HWID</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void onToggleRevokeKey(k.code)}
                            aria-label={
                              k.status === 'revoked'
                                ? `Reativar key ${k.code}`
                                : `Revogar key ${k.code}`
                            }
                            className={`sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] ${
                              k.status === 'revoked'
                                ? 'text-[var(--status-ok)]'
                                : 'text-[var(--status-err)]'
                            }`}
                          >
                            {k.status === 'revoked' ? (
                              <>
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>Reativar</span>
                              </>
                            ) : (
                              <>
                                <Ban className="h-3 w-3" aria-hidden="true" />
                                <span>Revogar</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : (
        <section className="sapekas-surface rounded-[24px] p-6 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="h-4 w-4 text-[var(--status-ok)]" aria-hidden="true" />
            <span>Licença vinculada à sua conta</span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Sua sessão está vinculada à key{' '}
            <strong className="font-mono">{session.keyMasked}</strong> neste dispositivo (
            <span className="font-mono">{session.hwid}</span>) até{' '}
            <strong>{formatLicenseDate(session.expiresAt)}</strong>.
          </p>
        </section>
      )}
    </div>
  );
}
