import {
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CATEGORY_LABELS, SAFETY_LABELS } from '../data/tweaks';
import type {
  CustomTweakDraft,
  SafetyLevel,
  TweakCategory,
  TweakModule,
} from '../types/optimizer';
import { filterTweaks, validateCustomTweak } from '../utils/optimizer';

interface TweakCatalogProps {
  tweaks: TweakModule[];
  selectedIds: Set<string>;
  onToggleTweak: (id: string) => void;
  onSelectAllVisible: (ids: string[]) => void;
  onClearAll: () => void;
  onAddCustomTweak: (draft: CustomTweakDraft) => void;
  onDeleteCustomTweak: (id: string) => void;
}

const CATEGORIES: Array<TweakCategory | 'todos'> = [
  'todos',
  'energia-cpu',
  'memoria-disco',
  'rede-latencia',
  'gpu-entrada',
  'privacidade',
];

const SAFETY_FILTERS: Array<SafetyLevel | 'todos'> = [
  'todos',
  'seguro',
  'avancado',
  'agressivo',
];

const EMPTY_DRAFT: CustomTweakDraft = {
  title: '',
  summary: '',
  category: 'energia-cpu',
  safety: 'seguro',
  applyCmd: '',
  revertCmd: '',
};

export function TweakCatalog({
  tweaks,
  selectedIds,
  onToggleTweak,
  onSelectAllVisible,
  onClearAll,
  onAddCustomTweak,
  onDeleteCustomTweak,
}: TweakCatalogProps) {
  const [category, setCategory] = useState<TweakCategory | 'todos'>('todos');
  const [safety, setSafety] = useState<SafetyLevel | 'todos'>('todos');
  const [search, setSearch] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState<CustomTweakDraft>(EMPTY_DRAFT);
  const [formErrors, setFormErrors] = useState<
    Partial<Record<keyof CustomTweakDraft, string>>
  >({});

  const visibleTweaks = filterTweaks(tweaks, {
    category,
    safety,
    search,
    onlySelected,
    selectedIds,
  });

  const handleSubmitCustom = (e: FormEvent) => {
    e.preventDefault();
    const check = validateCustomTweak(draft);
    if (!check.valid) {
      setFormErrors(check.errors);
      return;
    }
    onAddCustomTweak(draft);
    setDraft(EMPTY_DRAFT);
    setFormErrors({});
    setComposerOpen(false);
  };

  const safetyColorClass = (level: SafetyLevel) => {
    if (level === 'seguro') return 'text-[#15803D]';
    if (level === 'avancado') return 'text-[#B45309]';
    return 'text-[#B91C1C]';
  };

  return (
    <div className="space-y-6">
      {/* Header & quick controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111318]">
            Catálogo de Módulos Executáveis
          </h1>
          <p className="mt-1 text-sm text-[#525A6B]">
            Ative ou inspecione os comandos individuais que serão compilados no seu script.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectAllVisible(visibleTweaks.map((t) => t.id))}
            disabled={visibleTweaks.length === 0}
            className="rounded-lg border border-[#DDE2EA] bg-white px-3.5 py-2 text-xs font-medium text-[#111318] transition-colors hover:bg-[#F8FAFC] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Marcar Visíveis ({visibleTweaks.length})
          </button>
          <button
            type="button"
            onClick={onClearAll}
            disabled={selectedIds.size === 0}
            className="rounded-lg border border-[#DDE2EA] bg-white px-3.5 py-2 text-xs font-medium text-[#525A6B] transition-colors hover:text-[#111318] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Limpar Seleção
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            aria-expanded={composerOpen}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111318] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#232834] whitespace-nowrap shrink-0"
          >
            {composerOpen ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{composerOpen ? 'Fechar Formulário' : 'Adicionar Módulo'}</span>
          </button>
        </div>
      </div>

      {/* Custom Module Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmitCustom}
          noValidate
          className="rounded-xl border border-[#CBD5E1] bg-white p-6"
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#EAEFF5] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111318]">
                Novo Módulo Personalizado
              </h2>
              <p className="text-xs text-[#525A6B]">
                O comando adicionado será salvo no navegador e incluído nos scripts gerados.
              </p>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="custom-tweak-title"
                className="block text-xs font-medium text-[#334155]"
              >
                Nome do módulo
              </label>
              <input
                id="custom-tweak-title"
                type="text"
                value={draft.title}
                onChange={(e) => {
                  setDraft({ ...draft, title: e.target.value });
                  if (formErrors.title) setFormErrors({ ...formErrors, title: undefined });
                }}
                placeholder="Ex.: Limpar cache DirectX Shader"
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              {formErrors.title && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.title}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="custom-tweak-category"
                  className="block text-xs font-medium text-[#334155]"
                >
                  Categoria
                </label>
                <select
                  id="custom-tweak-category"
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as TweakCategory })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  {(Object.keys(CATEGORY_LABELS) as TweakCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="custom-tweak-safety"
                  className="block text-xs font-medium text-[#334155]"
                >
                  Nível de risco
                </label>
                <select
                  id="custom-tweak-safety"
                  value={draft.safety}
                  onChange={(e) =>
                    setDraft({ ...draft, safety: e.target.value as SafetyLevel })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  {(Object.keys(SAFETY_LABELS) as SafetyLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {SAFETY_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="custom-tweak-summary"
                className="block text-xs font-medium text-[#334155]"
              >
                Descrição curta
              </label>
              <input
                id="custom-tweak-summary"
                type="text"
                value={draft.summary}
                onChange={(e) => {
                  setDraft({ ...draft, summary: e.target.value });
                  if (formErrors.summary)
                    setFormErrors({ ...formErrors, summary: undefined });
                }}
                placeholder="Ex.: Remove arquivos de cache de shaders antigos para reconstrução limpa."
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              {formErrors.summary && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.summary}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="custom-tweak-apply"
                className="block text-xs font-medium text-[#334155]"
              >
                Comando de aplicação (CMD / PowerShell)
              </label>
              <input
                id="custom-tweak-apply"
                type="text"
                value={draft.applyCmd}
                onChange={(e) => {
                  setDraft({ ...draft, applyCmd: e.target.value });
                  if (formErrors.applyCmd)
                    setFormErrors({ ...formErrors, applyCmd: undefined });
                }}
                placeholder='Ex.: del /q /f "%LOCALAPPDATA%\D3DSCache\*"'
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
              {formErrors.applyCmd && (
                <p role="alert" className="mt-1 text-xs text-[#B91C1C]">
                  {formErrors.applyCmd}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="custom-tweak-revert"
                className="block text-xs font-medium text-[#334155]"
              >
                Comando de reversão (opcional)
              </label>
              <input
                id="custom-tweak-revert"
                type="text"
                value={draft.revertCmd}
                onChange={(e) => setDraft({ ...draft, revertCmd: e.target.value })}
                placeholder="Ex.: echo Reconstrucao automatica pelo Windows."
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false);
                setFormErrors({});
              }}
              className="rounded-lg border border-[#DDE2EA] px-4 py-2 text-xs font-medium text-[#525A6B] hover:text-[#111318]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF]"
            >
              Salvar Módulo
            </button>
          </div>
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#DDE2EA] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F1F4F9] p-1"
            role="group"
            aria-label="Filtrar por categoria"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  aria-pressed={active}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#111318] shadow-xs'
                      : 'text-[#525A6B] hover:text-[#111318]'
                  }`}
                >
                  {cat === 'todos' ? 'Todos' : CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <label htmlFor="tweak-search" className="sr-only">
              Buscar módulos ou comandos
            </label>
            <input
              id="tweak-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar módulo ou comando…"
              className="w-full rounded-lg border border-[#DDE2EA] bg-[#F8FAFC] py-2 pl-9 pr-3 text-sm text-[#111318] placeholder:text-[#64748B] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2F6] pt-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por nível de risco">
            <span className="mr-1 text-xs text-[#64748B]">Risco:</span>
            {SAFETY_FILTERS.map((lvl) => {
              const active = safety === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSafety(lvl)}
                  aria-pressed={active}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#111318] text-white'
                      : 'text-[#525A6B] hover:bg-[#F1F4F9] hover:text-[#111318]'
                  }`}
                >
                  {lvl === 'todos' ? 'Qualquer' : SAFETY_LABELS[lvl]}
                </button>
              );
            })}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#334155]">
            <input
              type="checkbox"
              checked={onlySelected}
              onChange={(e) => setOnlySelected(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#1D4ED8]"
            />
            <span>Mostrar apenas selecionados ({selectedIds.size})</span>
          </label>
        </div>
      </div>

      {/* Module rows */}
      {visibleTweaks.length === 0 ? (
        <div className="rounded-xl border border-[#DDE2EA] bg-white px-6 py-12 text-center">
          <p className="text-base font-semibold text-[#111318]">
            Nenhum módulo encontrado para os filtros ativos
          </p>
          <p className="mt-1 text-sm text-[#525A6B]">
            Redefina a busca ou troque a categoria para visualizar os ajustes disponíveis.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('todos');
              setSafety('todos');
              setSearch('');
              setOnlySelected(false);
            }}
            className="mt-4 rounded-lg bg-[#111318] px-4 py-2 text-xs font-medium text-white hover:bg-[#232834]"
          >
            Limpar Filtros
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#DDE2EA] bg-white divide-y divide-[#EAEFF5]">
          {visibleTweaks.map((tweak) => {
            const isSelected = selectedIds.has(tweak.id);
            const isExpanded = expandedId === tweak.id;
            return (
              <div
                key={tweak.id}
                className={`transition-colors ${
                  isSelected ? 'bg-[#F8FAFF]' : 'bg-white hover:bg-[#FAFBFD]'
                }`}
              >
                <div className="flex items-start gap-4 px-5 py-4">
                  <div className="pt-0.5">
                    <input
                      id={`toggle-${tweak.id}`}
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleTweak(tweak.id)}
                      aria-label={`Selecionar ${tweak.title}`}
                      className="h-4 w-4 cursor-pointer rounded border-[#CBD5E1] accent-[#1D4ED8]"
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <label
                        htmlFor={`toggle-${tweak.id}`}
                        className="cursor-pointer text-sm font-semibold text-[#111318]"
                      >
                        {tweak.title}
                      </label>

                      <div className="flex items-center gap-2 text-xs text-[#64748B]">
                        <span>{CATEGORY_LABELS[tweak.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${safetyColorClass(tweak.safety)}`}>
                          {SAFETY_LABELS[tweak.safety]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {tweak.requiresReboot ? 'Requer reinício' : 'Imediato'}
                        </span>
                        {tweak.isCustom && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-[#1D4ED8]">Personalizado</span>
                          </>
                        )}
                      </div>
                    </div>

                    <p className="mt-1 text-sm text-[#525A6B]">{tweak.summary}</p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                      <code className="max-w-full truncate font-mono text-xs text-[#475569]">
                        {tweak.applyCmd}
                      </code>

                      <div className="flex items-center gap-2 shrink-0">
                        {tweak.isCustom && (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomTweak(tweak.id)}
                            aria-label={`Excluir módulo ${tweak.title}`}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#B91C1C] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remover</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : tweak.id)}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[#334155] hover:bg-[#EEF2F6]"
                        >
                          <span>{isExpanded ? 'Ocultar comandos' : 'Inspecionar'}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#EAEFF5] bg-[#F8FAFC] px-5 py-4 pl-13 text-xs space-y-3">
                    <div>
                      <div className="font-medium text-[#334155]">Comando CMD (.bat)</div>
                      <pre className="mt-1 overflow-x-auto rounded-md bg-[#111318] p-3 font-mono text-[11px] text-[#E2E8F0]">
                        {tweak.applyCmd}
                      </pre>
                    </div>
                    <div>
                      <div className="font-medium text-[#334155]">
                        Comando PowerShell (.ps1)
                      </div>
                      <pre className="mt-1 overflow-x-auto rounded-md bg-[#111318] p-3 font-mono text-[11px] text-[#E2E8F0]">
                        {tweak.applyPs}
                      </pre>
                    </div>
                    <div>
                      <div className="font-medium text-[#334155]">
                        Comando de Reversão ({tweak.reversible ? 'Reversível' : 'Ação única'})
                      </div>
                      <pre className="mt-1 overflow-x-auto rounded-md border border-[#DDE2EA] bg-white p-3 font-mono text-[11px] text-[#334155]">
                        {tweak.revertCmd}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
