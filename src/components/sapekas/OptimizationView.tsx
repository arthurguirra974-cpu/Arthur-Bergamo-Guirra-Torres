import { Check, Loader2, RotateCcw, Search, Zap } from 'lucide-react';
import { useState } from 'react';
import promoTweaksImg from '../../assets/images/sapekas_promo_tweaks_1795696731234.jpg';
import {
  SAPEKAS_TWEAKS,
  TWEAK_GROUP_LABELS,
  TWEAK_TIER_LABELS,
} from '../../data/sapekasData';
import type {
  TweakApplyState,
  TweakGroup,
  TweakTier,
} from '../../types/sapekas';

interface OptimizationViewProps {
  tweakStates: Record<string, TweakApplyState>;
  onToggleTweak: (tweakId: string) => void;
  onRestoreAll: () => void;
}

const GROUPS: TweakGroup[] = [
  'energia-kernel',
  'gpu-jogos',
  'memoria-disco',
  'entrada',
  'rede',
  'sistema-servicos',
];

export function OptimizationView({
  tweakStates,
  onToggleTweak,
  onRestoreAll,
}: OptimizationViewProps) {
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState<TweakTier | 'todos'>('todos');
  const [bannerErr, setBannerErr] = useState(false);

  const appliedCount = SAPEKAS_TWEAKS.filter(
    (t) => tweakStates[t.id] === 'applied'
  ).length;

  const query = search.trim().toLowerCase();
  const filteredTweaks = SAPEKAS_TWEAKS.filter((t) => {
    if (tierFilter !== 'todos' && t.tier !== tierFilter) return false;
    if (query) {
      const hay = `${t.title} ${t.description}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const statusMeta = (state: TweakApplyState) => {
    switch (state) {
      case 'applied':
        return { text: 'Ativa', color: 'text-[var(--status-ok)]' };
      case 'pending':
        return { text: 'Aplicando…', color: 'text-[var(--status-warn)]' };
      case 'error':
        return { text: 'Erro', color: 'text-[var(--status-err)]' };
      default:
        return { text: 'Disponível', color: 'text-[var(--text-muted)]' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Royal Purple Hero Banner */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-7">
        {!bannerErr && (
          <img
            src={promoTweaksImg}
            alt="Hardware de alta precisão em estúdio escuro"
            referrerPolicy="no-referrer"
            onError={() => setBannerErr(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-55 mix-blend-luminosity select-none"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#10071e] via-[#10071e]/90 to-[#3b1578]/35"
        />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c084fc]">
              Desempenho & Latência
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Painel de Otimização
            </h1>
            <p className="mt-1.5 text-sm text-[#bcaad9]">
              <span className="font-mono font-semibold tabular-nums text-white">
                {appliedCount} / {SAPEKAS_TWEAKS.length}
              </span>{' '}
              otimizações ativas · Aplicação automática em segundo plano com restauração segura.
            </p>
          </div>

          <button
            type="button"
            onClick={onRestoreAll}
            disabled={appliedCount === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-[#4e2a85] bg-[#1a0d30]/90 px-4 py-2 text-xs font-medium text-white transition-colors hover:border-[#a855f7] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
            <span>Restaurar Tudo</span>
          </button>
        </div>
      </section>

      {/* Monochrome Filter Strip */}
      <div className="sapekas-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="sapekas-inset flex flex-wrap items-center gap-1 rounded-xl p-1"
          role="group"
          aria-label="Filtrar por nível"
        >
          {(['todos', 'basico', 'medio', 'avancado'] as const).map((tier) => {
            const active = tierFilter === tier;
            return (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                aria-pressed={active}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'sapekas-btn-primary'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tier === 'todos' ? 'Todos' : TWEAK_TIER_LABELS[tier]}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <label htmlFor="sapekas-tweak-search" className="sr-only">
            Buscar otimização
          </label>
          <input
            id="sapekas-tweak-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar otimização…"
            className="sapekas-inset w-full rounded-xl py-2 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>
      </div>

      {/* Clean Optimization Cards: Title + Short Description + Apply Button ONLY */}
      {filteredTweaks.length === 0 ? (
        <div className="sapekas-surface rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Nenhuma otimização encontrada
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Tente outro termo de busca ou redefina o nível selecionado.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setTierFilter('todos');
            }}
            className="sapekas-btn-primary mt-4 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            Limpar Filtros
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {GROUPS.map((group) => {
            const items = filteredTweaks.filter((t) => t.group === group);
            if (items.length === 0) return null;
            const activeInGroup = items.filter(
              (t) => tweakStates[t.id] === 'applied'
            ).length;

            return (
              <section key={group} aria-label={TWEAK_GROUP_LABELS[group]}>
                <div className="mb-3 flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-2">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {TWEAK_GROUP_LABELS[group]}
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {activeInGroup} / {items.length} ativos
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {items.map((tweak) => {
                    const state = tweakStates[tweak.id] ?? 'idle';
                    const isApplied = state === 'applied';
                    const isPending = state === 'pending';
                    const meta = statusMeta(state);

                    return (
                      <article
                        key={tweak.id}
                        className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors ${
                          isApplied
                            ? 'border-[var(--border-strong)] bg-[var(--bg-elevated)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              {tweak.title}
                            </h3>
                            <span className={`shrink-0 text-xs font-medium ${meta.color}`}>
                              {meta.text}
                            </span>
                          </div>

                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                            {tweak.description}
                          </p>

                          {tweak.warningNote && (
                            <p className="text-xs text-[var(--status-warn)]">
                              Aviso: {tweak.warningNote}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {TWEAK_TIER_LABELS[tweak.tier]} ·{' '}
                            {tweak.requiresReboot ? 'Requer reinício' : 'Efeito imediato'}
                          </span>

                          {isApplied ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-inset)] px-3 py-1.5 text-xs font-semibold text-[var(--status-ok)] whitespace-nowrap">
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Aplicada</span>
                              </span>
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => onToggleTweak(tweak.id)}
                                className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Restaurar anterior</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => onToggleTweak(tweak.id)}
                              className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                            >
                              {isPending ? (
                                <>
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  <span>Aplicando…</span>
                                </>
                              ) : (
                                <>
                                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Aplicar otimização</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Honest security transparency note */}
      <section className="sapekas-surface rounded-2xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
        <span className="font-semibold text-[var(--text-primary)]">
          Proteção de integridade ativa:
        </span>{' '}
        Ajustes críticos de inicialização, composição de tela e serviços essenciais permanecem protegidos automaticamente, e cada alteração salva sua configuração anterior para restauração rápida.
      </section>
    </div>
  );
}
