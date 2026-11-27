import { Check, Download, Save, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { PRESETS } from '../data/tweaks';
import type { SavedProfile, TweakModule } from '../types/optimizer';
import { calculateImpactMetrics, triggerFileDownload } from '../utils/optimizer';

interface ProfilesViewProps {
  allTweaks: TweakModule[];
  selectedIds: string[];
  activePresetId: string | null;
  savedProfiles: SavedProfile[];
  includeRestorePoint: boolean;
  onApplyPreset: (presetId: string) => void;
  onSaveProfile: (name: string) => void;
  onLoadSavedProfile: (profile: SavedProfile) => void;
  onDeleteSavedProfile: (id: string) => void;
}

export function ProfilesView({
  allTweaks,
  selectedIds,
  activePresetId,
  savedProfiles,
  includeRestorePoint,
  onApplyPreset,
  onSaveProfile,
  onLoadSavedProfile,
  onDeleteSavedProfile,
}: ProfilesViewProps) {
  const [profileName, setProfileName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = profileName.trim();
    if (cleaned.length < 3) {
      setNameError('Informe um nome com pelo menos 3 caracteres.');
      return;
    }
    if (selectedIds.length === 0) {
      setNameError('Selecione ao menos 1 módulo antes de salvar um perfil.');
      return;
    }
    onSaveProfile(cleaned);
    setProfileName('');
    setNameError(null);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      selectedTweakIds: selectedIds,
      includeRestorePoint,
      savedProfiles,
    };
    triggerFileDownload(
      JSON.stringify(payload, null, 2),
      'kinetik-perfis-backup.json',
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111318]">
            Perfis de Engenharia e Snapshots
          </h1>
          <p className="mt-1 text-sm text-[#525A6B]">
            Compare configurações pré-calibradas ou salve sua própria combinação para reutilizar em outras máquinas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportJson}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2EA] bg-white px-4 py-2 text-xs font-medium text-[#111318] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Exportar Backup JSON</span>
        </button>
      </div>

      {/* Presets comparison grid */}
      <section aria-label="Perfis pré-calibrados">
        <h2 className="text-base font-semibold text-[#111318]">
          01. Perfis Pré-Calibrados
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {PRESETS.map((preset) => {
            const metrics = calculateImpactMetrics(allTweaks, preset.tweakIds);
            const isActive = activePresetId === preset.id;
            return (
              <article
                key={preset.id}
                className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                  isActive
                    ? 'border-[#1D4ED8] bg-[#F8FAFF]'
                    : 'border-[#DDE2EA] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-base font-semibold text-[#111318]">
                      {preset.name}
                    </h3>
                    <span className="text-xs text-[#64748B]">
                      {preset.tweakIds.length} módulos · Risco {metrics.riskLevel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[#1D4ED8]">
                    {preset.audience}
                  </p>
                  <p className="mt-2 text-sm text-[#525A6B]">{preset.description}</p>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEFF5] pt-4">
                  <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#334155]">
                    <span>Lat. {metrics.latencyScore}%</span>
                    <span>GPU {metrics.graphicsScore}%</span>
                    <span>RAM {metrics.memoryScore}%</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-[#111318] text-white'
                        : 'border border-[#CBD5E1] bg-white text-[#111318] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {isActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{isActive ? 'Perfil Ativo' : 'Aplicar Perfil'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Save & manage custom profiles */}
      <section
        aria-label="Perfis salvos pelo usuário"
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <form
          onSubmit={handleSave}
          noValidate
          className="rounded-xl border border-[#DDE2EA] bg-white p-6 lg:col-span-5"
        >
          <h2 className="text-base font-semibold text-[#111318]">
            02. Salvar Seleção Atual
          </h2>
          <p className="mt-1 text-sm text-[#525A6B]">
            Armazene os {selectedIds.length} módulos selecionados localmente no navegador para acesso rápido.
          </p>

          <div className="mt-4">
            <label
              htmlFor="saved-profile-name"
              className="block text-xs font-medium text-[#334155]"
            >
              Nome do perfil
            </label>
            <input
              id="saved-profile-name"
              type="text"
              value={profileName}
              onChange={(e) => {
                setProfileName(e.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder="Ex.: Notebook Faculdade Silencioso"
              className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#111318] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
            />
            {nameError && (
              <p role="alert" className="mt-1.5 text-xs text-[#B91C1C]">
                {nameError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF]"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Salvar Perfil</span>
          </button>
        </form>

        <div className="rounded-xl border border-[#DDE2EA] bg-white p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#111318]">
            Meus Perfis Salvos ({savedProfiles.length})
          </h2>

          {savedProfiles.length === 0 ? (
            <p className="mt-4 text-sm text-[#64748B]">
              Nenhum perfil personalizado salvo ainda. Dê um nome à sua seleção ao lado para criar o primeiro snapshot.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[#EAEFF5]">
              {savedProfiles.map((prof) => (
                <li
                  key={prof.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#111318]">
                      {prof.name}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {prof.tweakIds.length} módulos · Salvo em {prof.createdAt}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onLoadSavedProfile(prof)}
                      className="rounded-lg border border-[#DDE2EA] px-3 py-1.5 text-xs font-medium text-[#111318] hover:bg-[#F8FAFC]"
                    >
                      Carregar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedProfile(prof.id)}
                      aria-label={`Excluir perfil ${prof.name}`}
                      className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
