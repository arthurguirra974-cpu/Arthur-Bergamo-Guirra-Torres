import { Monitor, RotateCcw, Save, Trash2, Zap } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { DisplayColorProfile, DisplayColorSettings } from '../../types/sapekas';

export const DEFAULT_DISPLAY_SETTINGS: DisplayColorSettings = {
  monitor: 'Principal - \\\\.\\DISPLAY1',
  saturation: 100,
  gamma: 1.0,
  brightness: 100,
  contrast: 100,
  temperature: 0,
  resolution: '1920x1080',
  refreshHz: 144,
};

export const BUILTIN_COLOR_PROFILES: DisplayColorProfile[] = [
  {
    id: 'clr-padrao',
    name: 'Padrão Neutro',
    settings: { ...DEFAULT_DISPLAY_SETTINGS },
  },
  {
    id: 'clr-vibrante',
    name: 'Competitivo Vibrante',
    settings: {
      ...DEFAULT_DISPLAY_SETTINGS,
      saturation: 145,
      gamma: 1.12,
      brightness: 105,
      contrast: 112,
      temperature: 6,
    },
  },
  {
    id: 'clr-valorant',
    name: 'Valorant Alto Contraste',
    settings: {
      ...DEFAULT_DISPLAY_SETTINGS,
      saturation: 165,
      gamma: 1.18,
      brightness: 108,
      contrast: 118,
      temperature: 10,
    },
  },
];

interface DisplayViewProps {
  settings: DisplayColorSettings;
  savedProfiles: DisplayColorProfile[];
  onChangeSettings: (patch: Partial<DisplayColorSettings>) => void;
  onResetSettings: () => void;
  onSaveProfile: (name: string) => void;
  onLoadProfile: (profile: DisplayColorProfile) => void;
  onDeleteProfile: (id: string) => void;
  onApplyDisplay: (settings: DisplayColorSettings) => Promise<void>;
}

const RESOLUTIONS = ['1920x1080', '1440x1080 (4:3)', '1280x960 (4:3)', '2560x1440'];
const REFRESH_RATES = [60, 120, 144, 165, 240, 360];

export function DisplayView({
  settings,
  savedProfiles,
  onChangeSettings,
  onResetSettings,
  onSaveProfile,
  onLoadProfile,
  onDeleteProfile,
  onApplyDisplay,
}: DisplayViewProps) {
  const [profileName, setProfileName] = useState('');
  const [mascotErr, setMascotErr] = useState(false);
  const [applying, setApplying] = useState(false);

  // Compute live CSS filter from sliders for the Color Preview canvas
  const previewFilter = [
    `saturate(${settings.saturation}%)`,
    `brightness(${Math.round(settings.brightness * (0.65 + settings.gamma * 0.35))}%)`,
    `contrast(${settings.contrast}%)`,
    `hue-rotate(${Math.round(settings.temperature * 0.45)}deg)`,
  ].join(' ');

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = profileName.trim();
    if (!trimmed) return;
    onSaveProfile(trimmed);
    setProfileName('');
  };

  const handleApplyToMonitor = async () => {
    if (applying) return;
    setApplying(true);
    await onApplyDisplay(settings);
    setApplying(false);
  };

  const allProfiles = [...BUILTIN_COLOR_PROFILES, ...savedProfiles];

  return (
    <div className="space-y-6">
      {/* Hero Banner matching reference Display Studio screenshot */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c084fc]">
            Sapekas · Display Studio
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Sua tela. <span className="text-[#c084fc]">Do seu jeito.</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#bcaad9]">
            Ajuste saturação, gamma, brilho, contraste e temperatura em tempo real, salve perfis de cor e aplique a calibração direto no monitor.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#d8b4fe]">
            <span>Cores e gamma</span>
            <span aria-hidden="true" className="text-[#6d4f9c]">·</span>
            <span>Resoluções e Hz</span>
            <span aria-hidden="true" className="text-[#6d4f9c]">·</span>
            <span>Perfis salvos localmente</span>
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

      {/* Main 2-Column Calibration & Live Color Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Color Sliders + Resolution & Hz */}
        <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 lg:col-span-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Calibração
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                Controle de cores
              </h2>
            </div>
            <button
              type="button"
              onClick={onResetSettings}
              className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restaurar anterior</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="display-monitor-select"
              className="block text-xs text-[var(--text-secondary)]"
            >
              Monitor para gamma
            </label>
            <select
              id="display-monitor-select"
              value={settings.monitor}
              onChange={(e) => onChangeSettings({ monitor: e.target.value })}
              className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="Principal - \\.\DISPLAY1">Principal - \\.\DISPLAY1</option>
              <option value="Secundário - \\.\DISPLAY2">Secundário - \\.\DISPLAY2</option>
            </select>
          </div>

          {/* Sliders */}
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-saturation" className="font-semibold text-[var(--text-primary)]">
                  Saturação
                </label>
                <span className="font-mono tabular-nums text-[var(--accent-soft)]">
                  {settings.saturation}%
                </span>
              </div>
              <input
                id="slider-saturation"
                type="range"
                min={0}
                max={200}
                step={5}
                value={settings.saturation}
                onChange={(e) => onChangeSettings({ saturation: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-gamma" className="font-semibold text-[var(--text-primary)]">
                  Gamma
                </label>
                <span className="font-mono tabular-nums text-[var(--accent-soft)]">
                  {settings.gamma.toFixed(2)}
                </span>
              </div>
              <input
                id="slider-gamma"
                type="range"
                min={0.5}
                max={2.0}
                step={0.02}
                value={settings.gamma}
                onChange={(e) => onChangeSettings({ gamma: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-brightness" className="font-semibold text-[var(--text-primary)]">
                  Brilho
                </label>
                <span className="font-mono tabular-nums text-[var(--accent-soft)]">
                  {settings.brightness}%
                </span>
              </div>
              <input
                id="slider-brightness"
                type="range"
                min={50}
                max={150}
                step={1}
                value={settings.brightness}
                onChange={(e) => onChangeSettings({ brightness: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-contrast" className="font-semibold text-[var(--text-primary)]">
                  Contraste
                </label>
                <span className="font-mono tabular-nums text-[var(--accent-soft)]">
                  {settings.contrast}%
                </span>
              </div>
              <input
                id="slider-contrast"
                type="range"
                min={50}
                max={150}
                step={1}
                value={settings.contrast}
                onChange={(e) => onChangeSettings({ contrast: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="slider-temperature" className="font-semibold text-[var(--text-primary)]">
                  Temperatura
                </label>
                <span className="font-mono tabular-nums text-[var(--accent-soft)]">
                  {settings.temperature > 0 ? `+${settings.temperature}` : settings.temperature}
                </span>
              </div>
              <input
                id="slider-temperature"
                type="range"
                min={-50}
                max={50}
                step={1}
                value={settings.temperature}
                onChange={(e) => onChangeSettings({ temperature: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>
          </div>

          {/* Resolution & Refresh Rate */}
          <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <Monitor className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                <span>Resolução & Frequência (Hz)</span>
              </div>
              <span className="font-mono text-xs text-[var(--text-muted)]">
                {settings.resolution} · {settings.refreshHz}Hz
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {RESOLUTIONS.map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => onChangeSettings({ resolution: res })}
                  className={`rounded-xl px-3 py-2 font-mono text-xs font-medium transition-colors ${
                    settings.resolution === res
                      ? 'sapekas-btn-primary'
                      : 'sapekas-btn-ghost'
                  }`}
                >
                  {res}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REFRESH_RATES.map((hz) => (
                <button
                  key={hz}
                  type="button"
                  onClick={() => onChangeSettings({ refreshHz: hz })}
                  className={`rounded-lg px-2.5 py-1.5 font-mono text-xs font-medium transition-colors ${
                    settings.refreshHz === hz
                      ? 'sapekas-btn-primary'
                      : 'sapekas-btn-ghost'
                  }`}
                >
                  {hz}Hz
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={applying}
              onClick={() => void handleApplyToMonitor()}
              className="sapekas-btn-primary mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
            >
              <Zap className="h-4 w-4" aria-hidden="true" />
              <span>{applying ? 'Aplicando calibração…' : 'Aplicar otimização'}</span>
            </button>
          </div>
        </section>

        {/* Right Column: Live Color Preview + Saved Profiles */}
        <div className="space-y-6 lg:col-span-6">
          {/* Live Color Preview matching screenshot #1 */}
          <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Visualização
                </div>
                <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                  Prévia de cores
                </h2>
              </div>
              <span className="text-xs text-[var(--text-muted)]">Tempo real</span>
            </div>

            <div
              data-testid="display-color-preview"
              style={{ filter: previewFilter }}
              className="relative overflow-hidden rounded-2xl border border-[#341c5c] bg-[#0e071a] px-6 pb-6 pt-10 transition-[filter] duration-150"
            >
              {/* Glowing Gradient Orb */}
              <div
                aria-hidden="true"
                className="mx-auto -mt-14 h-28 w-28 rounded-full bg-gradient-to-tr from-[#f42b92] via-[#8b2cf5] to-[#38bdf8] shadow-[0_0_48px_rgba(139,44,245,0.55)]"
              />
              <div className="mt-4 text-center font-display text-xs font-bold tracking-[0.26em] text-white">
                COLOR / SAPEKAS
              </div>

              {/* 5 Calibration Color Bars */}
              <div className="mt-5 grid h-8 grid-cols-5 overflow-hidden rounded-xl">
                <div className="bg-[#f85c6b]" />
                <div className="bg-[#fbbf45]" />
                <div className="bg-[#45c7a8]" />
                <div className="bg-[#4a7cf6]" />
                <div className="bg-[#a855f7]" />
              </div>

              {/* Luminance Grayscale Ramp */}
              <div className="mt-3 h-3 w-full rounded-full bg-gradient-to-r from-[#05030a] via-[#7c6a9c] to-[#ffffff]" />
            </div>

            <p className="text-xs text-[var(--text-secondary)]">
              A prévia atualiza ao vivo conforme você arrasta os controles para comparar saturação, contraste e gamma antes de salvar seu perfil.
            </p>
          </section>

          {/* Saved Color Profiles */}
          <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 space-y-4">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Seus ajustes
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
                Perfis de cor
              </h2>
            </div>

            <form onSubmit={handleSaveSubmit} className="flex gap-2">
              <label htmlFor="color-profile-name" className="sr-only">
                Nome do perfil de cor
              </label>
              <input
                id="color-profile-name"
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Nome do perfil (ex: FiveM Dia)"
                className="h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!profileName.trim()}
                className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Salvar</span>
              </button>
            </form>

            <div className="space-y-2">
              {allProfiles.map((prof) => {
                const isCustom = savedProfiles.some((p) => p.id === prof.id);
                return (
                  <div
                    key={prof.id}
                    className="sapekas-inset flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {prof.name}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--text-muted)]">
                        Sat {prof.settings.saturation}% · Gamma {prof.settings.gamma.toFixed(2)} · Contraste {prof.settings.contrast}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadProfile(prof)}
                        className="sapekas-btn-ghost rounded-lg px-2.5 py-1 text-xs font-medium"
                      >
                        Carregar
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteProfile(prof.id)}
                          aria-label={`Excluir perfil ${prof.name}`}
                          className="sapekas-btn-ghost rounded-lg p-1.5 text-[var(--status-err)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
