import { Check, Play, Wrench, Zap } from 'lucide-react';
import { useState } from 'react';
import { CLEANUP_TARGETS } from '../../data/sapekasData';
import { calculateCleanupTotalMb } from '../../utils/sapekas';
import { AnimatedDriveCard } from './DeviceIllustrations';

interface CleanupViewProps {
  selectedCleanupIds: string[];
  onToggleCleanupId: (id: string) => void;
  totalFreedMb: number;
  onRunCleanup: (ids: string[], estimatedMb: number) => Promise<boolean>;
  onRunSystemRepair: () => Promise<void>;
  repairBusy?: boolean;
}

export function CleanupView({
  selectedCleanupIds,
  onToggleCleanupId,
  totalFreedMb,
  onRunCleanup,
  onRunSystemRepair,
  repairBusy = false,
}: CleanupViewProps) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [lastCleanedMb, setLastCleanedMb] = useState<number | null>(null);

  const selectedSet = new Set(selectedCleanupIds);
  const estimatedMb = calculateCleanupTotalMb(selectedCleanupIds);

  const handleRunCleanup = async () => {
    if (selectedCleanupIds.length === 0 || running) return;
    setRunning(true);
    setProgress(25);
    const timer = window.setInterval(() => {
      setProgress((prev) => Math.min(90, prev + 18));
    }, 160);
    const ok = await onRunCleanup(selectedCleanupIds, estimatedMb);
    window.clearInterval(timer);
    setProgress(ok ? 100 : 0);
    setRunning(false);
    if (ok) {
      setLastCleanedMb(estimatedMb);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Manutenção & Integridade
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Limpeza e Reparo do Sistema
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Remove temporários, cache de miniaturas, cache de atualização, Lixeira e cache de rede sem tocar em arquivos pessoais.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleRunCleanup()}
          disabled={selectedCleanupIds.length === 0 || running}
          className="sapekas-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
        >
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {running
              ? `Limpando (${progress}%)…`
              : `Aplicar otimização (~${estimatedMb} MB)`}
          </span>
        </button>
      </div>

      {/* 2-Column Editorial Workspace: Animated Monochrome Drive Card + Checklist */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <AnimatedDriveCard
            cleaning={running}
            progress={progress}
            estimatedMb={estimatedMb}
            totalFreedMb={totalFreedMb}
            selectedCount={selectedCleanupIds.length}
          />

          <div className="sapekas-surface rounded-2xl p-4 text-xs text-[var(--text-secondary)]">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Status da Última Execução
            </div>
            <div className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
              {lastCleanedMb !== null ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--status-ok)]">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>~{lastCleanedMb} MB liberados com sucesso</span>
                </span>
              ) : (
                'Aguardando execução'
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7 content-start">
          {CLEANUP_TARGETS.map((item) => {
            const checked = selectedSet.has(item.id);
            return (
              <label
                key={item.id}
                className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors ${
                  checked
                    ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleCleanupId(item.id)}
                  className="mt-0.5 h-4 w-4 rounded accent-[var(--text-primary)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] shrink-0">
                      ~{item.estimatedMb} MB
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {item.detail}
                  </p>
                  {!item.safe && (
                    <p className="mt-1 text-[11px] text-[var(--status-warn)]">
                      Feche os navegadores antes de aplicar esta limpeza.
                    </p>
                  )}
                </div>
              </label>
            );
          })}
        </div>
      </div>

      {/* Integrated Windows Integrity Repair Card */}
      <section className="sapekas-surface flex flex-col gap-4 rounded-[22px] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="sapekas-inset rounded-xl p-2.5 text-[var(--text-primary)]">
            <Wrench className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Verificação e Reparo do Windows
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Verifica e corrige arquivos protegidos do Windows automaticamente em segundo plano e reativa serviços essenciais do sistema.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={repairBusy}
          onClick={() => void onRunSystemRepair()}
          className="sapekas-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{repairBusy ? 'Verificando…' : 'Aplicar otimização'}</span>
        </button>
      </section>
    </div>
  );
}
