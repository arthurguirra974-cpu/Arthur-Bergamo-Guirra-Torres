import { Check, Cpu, RotateCcw, Zap } from 'lucide-react';
import { useState } from 'react';
import { RAM_PRESETS_GB, type RamPresetGb } from '../../utils/sapekas';

interface MemoryViewProps {
  appliedRamGb: RamPresetGb | null;
  pendingRam?: boolean;
  onApplyRamPreset: (ramGb: RamPresetGb) => void;
  onResetRamPreset: () => void;
}

const RAM_META: Record<
  RamPresetGb,
  { tier: string; desc: string }
> = {
  4: { tier: 'ESTÁVEL', desc: 'Otimiza o gerenciamento de serviços para sistemas com 4GB de RAM.' },
  6: { tier: 'BALANCEADO', desc: 'Reduz fragmentação e melhora a estabilidade para 6GB de RAM.' },
  8: { tier: 'RECOMENDADO', desc: 'Equilibra processos em segundo plano para sistemas com 8GB de RAM.' },
  12: { tier: 'INTERMEDIÁRIO', desc: 'Agrupa processos do sistema para maior fluidez com 12GB de RAM.' },
  16: { tier: 'PERFORMANCE', desc: 'Configuração ideal para jogos competitivos em PCs com 16GB de RAM.' },
  32: { tier: 'AVANÇADO', desc: 'Ajustado para multitarefa pesada e máximo rendimento com 32GB+ de RAM.' },
};

export function MemoryView({
  appliedRamGb,
  pendingRam = false,
  onApplyRamPreset,
  onResetRamPreset,
}: MemoryViewProps) {
  const [selectedGb, setSelectedGb] = useState<RamPresetGb>(appliedRamGb ?? 16);
  const [mascotErr, setMascotErr] = useState(false);

  const isApplied = appliedRamGb === selectedGb;
  const meta = RAM_META[selectedGb];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c084fc]">
            Sapekas Memory Control
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Sistema de memória <span className="text-[#c084fc]">RAM</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#bcaad9]">
            Escolha a quantidade de RAM do seu PC e clique em Aplicar otimização para ajustar o gerenciamento de memória automaticamente em segundo plano.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#d8b4fe]">
            <span>
              RAM escolhida: <strong className="font-mono text-white">{selectedGb}GB</strong>
            </span>
            <span aria-hidden="true" className="text-[#6d4f9c]">·</span>
            <span>
              Status:{' '}
              <strong className={isApplied ? 'text-[#4ade80]' : 'text-[#fbbf24]'}>
                {isApplied ? 'Aplicado' : 'Disponível'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-[#6d4f9c]">·</span>
            <span>
              Perfil: <strong className="text-white">{meta.tier}</strong>
            </span>
          </div>
        </div>

        {!mascotErr && (
          <img
            src="/spk-mascot.png"
            alt="Mascote Sapekas"
            referrerPolicy="no-referrer"
            onError={() => setMascotErr(true)}
            className="sapekas-mascot-blend hidden md:block h-32 w-32 shrink-0 object-contain drop-shadow-[0_12px_28px_rgba(139,44,245,0.5)] select-none"
          />
        )}
      </section>

      {/* Main 2-column Memory Selector + Hardware Module Showcase */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: 2x3 RAM Option Cards */}
        <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Quantidade de RAM
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                Escolha uma opção
              </h2>
            </div>
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              Selecionado: <strong className="text-[var(--text-primary)]">{selectedGb}GB</strong>
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Selecionar quantidade de memória RAM"
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {RAM_PRESETS_GB.map((gb) => {
              const active = selectedGb === gb;
              const info = RAM_META[gb];
              return (
                <button
                  key={gb}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelectedGb(gb)}
                  className={`relative flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-soft)]">
                      <Cpu className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {active && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                      {gb}GB
                    </div>
                    <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-soft)]">
                      {info.tier}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {info.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Visual DDR RAM Module Card + Apply Box */}
        <div className="space-y-5 lg:col-span-5">
          {/* Hardware Module Visualization */}
          <div className="sapekas-surface sapekas-device-grid rounded-[24px] p-5 flex items-center justify-center">
            <div className="w-full max-w-[400px] rounded-[20px] border border-[#4c2889] bg-gradient-to-br from-[#170c2b] via-[#10071f] to-[#1e1038] p-5 text-white shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#c084fc]">
                    SAPEKAS · MEMORY MODULE
                  </div>
                  <div className="mt-1 font-display text-4xl font-bold tabular-nums text-white">
                    {selectedGb}GB
                  </div>
                  <div className="mt-0.5 text-xs text-[#bcaad9]">
                    DDR4 / DDR5 · Perfil inteligente · Windows
                  </div>
                </div>
                <div className="text-right font-mono text-[11px]">
                  <div className={isApplied ? 'text-[#4ade80] font-semibold' : 'text-[#c084fc] font-semibold'}>
                    {isApplied ? 'APLICADO' : 'PRONTO'}
                  </div>
                  <div className="mt-1 text-[#9c87c4]">Perfil {selectedGb}GB</div>
                </div>
              </div>

              {/* 4 RAM IC Chips */}
              <div className="mt-5 grid grid-cols-4 gap-2">
                {['IC 1', 'IC 2', 'IC 3', 'IC 4'].map((chip) => (
                  <div
                    key={chip}
                    className="rounded-lg border border-[#3a2066] bg-[#0b0516] px-2 py-2.5"
                  >
                    <div className="space-y-1 opacity-60">
                      <div className="h-0.5 w-full rounded bg-[#8b2cf5]" />
                      <div className="h-0.5 w-4/5 rounded bg-[#a855f7]" />
                      <div className="h-0.5 w-3/5 rounded bg-[#6d35c4]" />
                    </div>
                    <div className="mt-2 font-mono text-[9px] text-[#9c87c4]">{chip}</div>
                  </div>
                ))}
              </div>

              {/* Edge Connector Pins */}
              <div className="mt-5 flex items-center justify-between gap-3">
                <div className="flex flex-1 gap-0.5">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <div
                      key={`l-${i}`}
                      className="h-3 flex-1 rounded-t-xs bg-gradient-to-b from-[#d8b4fe] to-[#7c3aed]"
                    />
                  ))}
                </div>
                <div className="h-3 w-3 rounded-full bg-[#090512]" aria-hidden="true" />
                <div className="flex flex-1 gap-0.5">
                  {Array.from({ length: 14 }).map((_, i) => (
                    <div
                      key={`r-${i}`}
                      className="h-3 flex-1 rounded-t-xs bg-gradient-to-b from-[#d8b4fe] to-[#7c3aed]"
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Ready to Apply Action Card */}
          <section className="sapekas-surface rounded-[24px] p-5 space-y-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Otimização de Memória ({selectedGb}GB)
              </div>
              <h3 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                {isApplied ? `Otimização ${selectedGb}GB ativa` : `Perfil de RAM ${selectedGb}GB`}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                {meta.desc} O aplicativo salva a configuração anterior automaticamente antes de aplicar.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={pendingRam}
                onClick={() => onApplyRamPreset(selectedGb)}
                className="sapekas-btn-primary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
              >
                <Zap className="h-4 w-4" aria-hidden="true" />
                <span>
                  {pendingRam
                    ? 'Aplicando otimização…'
                    : isApplied
                    ? `Reaplicar otimização (${selectedGb}GB)`
                    : 'Aplicar otimização'}
                </span>
              </button>
              {appliedRamGb !== null && (
                <button
                  type="button"
                  disabled={pendingRam}
                  onClick={onResetRamPreset}
                  className="sapekas-btn-ghost inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Restaurar anterior</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
