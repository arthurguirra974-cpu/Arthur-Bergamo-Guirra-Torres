import { Check, Cpu, Flame, Trash2 } from 'lucide-react';
import { useState } from 'react';
import heroFiveMImg from '../../assets/images/sapekas_hero_fivem_1795696732709.jpg';
import type { FiveMConfig } from '../../types/sapekas';
import { computeAffinityMask } from '../../utils/sapekas';

interface FiveMViewProps {
  config: FiveMConfig;
  totalCores: number;
  onChangeConfig: (patch: Partial<FiveMConfig>) => void;
  onRunFiveMBooster: () => void;
  onCleanFiveMCache: () => Promise<void>;
  boosterProgress: number | null;
}

export function FiveMView({
  config,
  totalCores,
  onChangeConfig,
  onRunFiveMBooster,
  onCleanFiveMCache,
  boosterProgress,
}: FiveMViewProps) {
  const [cacheCleaned, setCacheCleaned] = useState(false);
  const [bannerErr, setBannerErr] = useState(false);

  const coreCount = Math.max(4, Math.min(16, totalCores || 8));
  const affinityMask = computeAffinityMask(config.affinityCores);

  const toggleCore = (coreIndex: number) => {
    const exists = config.affinityCores.includes(coreIndex);
    const next = exists
      ? config.affinityCores.filter((c) => c !== coreIndex)
      : [...config.affinityCores, coreIndex].sort((a, b) => a - b);
    if (next.length === 0) return;
    onChangeConfig({ affinityCores: next });
  };

  const handleCleanCache = async () => {
    await onCleanFiveMCache();
    setCacheCleaned(true);
  };

  const isBoosting = boosterProgress !== null;

  return (
    <div className="space-y-6">
      {/* Royal Purple FiveM Hero */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-7">
        {!bannerErr && (
          <img
            src={heroFiveMImg}
            alt="Esportivo urbano em estúdio noturno para o módulo FiveM"
            referrerPolicy="no-referrer"
            onError={() => setBannerErr(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-60 mix-blend-luminosity select-none"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#10071e] via-[#10071e]/90 to-[#4c1d95]/30"
        />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c084fc]">
              GTA V / FiveM · Sem Injeção ou Hook
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              FiveM — Cache, Prioridade e Afinidade
            </h1>
            <p className="mt-1.5 text-sm text-[#bcaad9]">
              Ferramentas legítimas de limpeza de cache, prioridade de processo e máscara de afinidade de núcleos.
            </p>
          </div>

          <button
            type="button"
            onClick={onRunFiveMBooster}
            disabled={isBoosting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#8b2cf5] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#9d4edd] disabled:opacity-60 whitespace-nowrap"
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isBoosting ? `Aplicando (${boosterProgress}%)…` : 'Aplicar otimização'}
            </span>
          </button>
        </div>

        {isBoosting && (
          <div className="relative z-10 mt-5 max-w-xl">
            <div className="flex justify-between text-xs text-[#bcaad9]">
              <span>Aplicando tweaks de Energia/Jogos e limpando cache do FiveM…</span>
              <span className="font-mono tabular-nums text-white">{boosterProgress}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#2a174a]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#8b2cf5] to-[#f42b92] transition-all duration-150"
                style={{ width: `${boosterProgress}%` }}
              />
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Cache & Process Controls */}
        <section className="sapekas-surface space-y-5 rounded-[24px] p-5 lg:col-span-6">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Diretório e Cache Cleaner
            </h2>
            <label
              htmlFor="fivem-path"
              className="mt-3 block text-xs text-[var(--text-secondary)]"
            >
              Pasta FiveM.app
            </label>
            <input
              id="fivem-path"
              type="text"
              value={config.installPath}
              onChange={(e) => onChangeConfig({ installPath: e.target.value })}
              className="sapekas-inset mt-1.5 w-full rounded-xl px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <div className="sapekas-inset flex items-center justify-between rounded-2xl p-4">
            <div>
              <div className="text-xs text-[var(--text-muted)]">
                Cache Estimado (data/cache + server-cache)
              </div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                {config.cacheMb} MB
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleCleanCache()}
              className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
            >
              {cacheCleaned ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--status-ok)]" aria-hidden="true" />
                  <span>Cache Limpo</span>
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Limpar Cache</span>
                </>
              )}
            </button>
          </div>

          <div>
            <div className="text-xs font-medium text-[var(--text-secondary)]">
              Prioridade do Processo (FiveM.exe / GTA5.exe)
            </div>
            <div
              className="mt-2 grid grid-cols-3 gap-2"
              role="group"
              aria-label="Prioridade de processo FiveM"
            >
              {(['Normal', 'Acima do Normal', 'Alta'] as const).map((prio) => {
                const active = config.priority === prio;
                return (
                  <button
                    key={prio}
                    type="button"
                    onClick={() => onChangeConfig({ priority: prio })}
                    aria-pressed={active}
                    className={`rounded-xl py-2 text-xs font-medium transition-colors ${
                      active ? 'sapekas-btn-primary' : 'sapekas-btn-ghost'
                    }`}
                  >
                    {prio}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* CPU Core Affinity Selector */}
        <section className="sapekas-surface flex flex-col justify-between rounded-[24px] p-5 lg:col-span-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[var(--text-primary)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Afinidade de Núcleos de CPU
                </h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                Máscara: 0x{affinityMask.toString(16).toUpperCase()} ({config.affinityCores.length}/{coreCount})
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Selecione quais threads serão dedicadas ao FiveM.exe. Deixar Core 0 livre para o Windows pode reduzir travamentos em alguns CPUs.
            </p>

            <div className="mt-4 grid grid-cols-4 gap-2">
              {Array.from({ length: coreCount }, (_, i) => {
                const selected = config.affinityCores.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleCore(i)}
                    aria-pressed={selected}
                    className={`rounded-xl border py-2.5 font-mono text-xs font-semibold transition-colors ${
                      selected
                        ? 'sapekas-btn-primary border-transparent'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    CPU {i}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  affinityCores: Array.from({ length: coreCount }, (_, i) => i),
                })
              }
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Selecionar todos os núcleos
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConfig({
                  affinityCores: Array.from({ length: coreCount }, (_, i) => i).filter(
                    (i) => i !== 0
                  ),
                })
              }
              className="font-semibold text-[var(--text-primary)] hover:underline"
            >
              Reservar CPU 0 para o Windows
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
