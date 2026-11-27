import {
  Check,
  Crosshair,
  Download,
  Droplet,
  Eye,
  Maximize2,
  RotateCcw,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import fpsMapBackdrop from '../../assets/images/crosshair_fps_map_bg_1795703115922.jpg';
import {
  CROSSHAIR_STYLE_LABELS,
  CROSSHAIR_SWATCHES,
  DEFAULT_CROSSHAIR_CONFIG,
  DEFAULT_CROSSHAIR_PRESETS,
  normalizeHexColor,
  type CrosshairConfig,
  type CrosshairHotkey,
  type CrosshairPreset,
  type CrosshairStyle,
} from '../../utils/crosshair';
import {
  CROSSHAIR_HOTKEY_OPTIONS,
  isNativeDesktopHost,
} from '../../utils/nativeDesktopBridge';
import { CrosshairSvg } from './CrosshairSvg';
import { NeonSwitch } from './NeonSwitch';

type EditorTab = 'estilo' | 'cor' | 'tamanho' | 'espessura' | 'avancado';
type PreviewBg = 'mapa' | 'escuro' | 'claro' | 'cinza';

interface CrosshairViewProps {
  enabled: boolean;
  config: CrosshairConfig;
  customPresets: CrosshairPreset[];
  authToken?: string | null;
  onToggleEnabled: () => void;
  onEnableAndApply: () => void;
  onDisableAndClose: () => void;
  onChangeConfig: (patch: Partial<CrosshairConfig>) => void;
  onResetConfig: () => void;
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: CrosshairPreset) => void;
  onDeletePreset: (id: string) => void;
  onLog: (category: string, action: string, status?: 'ok' | 'aviso' | 'erro') => void;
  onNotify: (msg: string) => void;
}

const STYLE_ORDER: CrosshairStyle[] = [
  'cross',
  'dot',
  'cross-dot',
  'x',
  'circle-dot',
  'brackets',
];

export function CrosshairView({
  enabled,
  config,
  customPresets,
  authToken,
  onToggleEnabled,
  onEnableAndApply,
  onDisableAndClose,
  onChangeConfig,
  onResetConfig,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onLog,
  onNotify,
}: CrosshairViewProps) {
  const nativeDesktop = isNativeDesktopHost();
  const [activeTab, setActiveTab] = useState<EditorTab>('estilo');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('mapa');
  const [fullscreenPreview, setFullscreenPreview] = useState(false);
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [hexDraft, setHexDraft] = useState(config.color);
  const [mapImgErr, setMapImgErr] = useState(false);

  const allPresets = [...DEFAULT_CROSSHAIR_PRESETS, ...customPresets];

  const handleSaveSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = presetName.trim();
    if (!clean) return;
    onSavePreset(clean);
    setPresetName('');
    setShowSaveForm(false);
  };

  const [downloadingExe, setDownloadingExe] = useState(false);

  const handleDownloadWindowsOverlayExe = async () => {
    if (downloadingExe) return;
    setDownloadingExe(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch('/api/download/mira-fixa.exe', {
        method: 'POST',
        headers,
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Falha ao compilar Mira Fixa .exe');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'SapekasMiraFixa.exe';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onLog(
        'Mira Fixa',
        `Executável SapekasMiraFixa.exe baixado (${CROSSHAIR_STYLE_LABELS[config.style]}, ${config.color}).`
      );
      onNotify('SapekasMiraFixa.exe baixado! Abra no Windows (F8 oculta/mostra, F9 fecha).');
    } catch {
      onLog('Mira Fixa', 'Erro ao baixar executável isolado da Mira Fixa.', 'erro');
      onNotify('Não foi possível gerar o executável isolado. Use a Mira Fixa integrada do aplicativo!');
    } finally {
      setDownloadingExe(false);
    }
  };

  const previewSurfaceClass =
    previewBg === 'escuro'
      ? 'bg-[#080510]'
      : previewBg === 'claro'
      ? 'bg-[#e8e4f0]'
      : previewBg === 'cinza'
      ? 'bg-[#363242]'
      : 'bg-[#1a1426]';

  return (
    <div className="space-y-6">
      {/* Header matching CLE4N MIRA FIXA reference in Sapekas Royal Purple theme */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-7 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c084fc]">
            Sapekas · Mira Fixa ({nativeDesktop ? 'Overlay Windows Integrado' : 'Overlay TopMost Windows'})
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Personalize <span className="text-[#c084fc]">sua mira</span>
          </h1>
          <p className="mt-1.5 text-sm text-[#bcaad9]">
            Fica fixa no centro da tela do Windows sobre jogos em Janela sem Bordas, sem fundo preto e sem seguir o mouse. Atalho global:{' '}
            <kbd className="rounded border border-[#4e2a85] bg-[#160a2a] px-1.5 py-0.5 font-mono text-[11px] text-[#e9d5ff]">
              {config.hotkey ?? 'F8'}
            </kbd>
          </p>
        </div>

        {/* Top-Right Mira Fixa Master Switch Card */}
        <div className="flex items-center gap-3 rounded-2xl border border-[#45247a] bg-[#140a26]/95 px-4 py-3 shrink-0">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#5c31a6] bg-[#1d0f36] text-[#c084fc]">
            <Crosshair className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-[100px]">
            <div className="text-xs font-bold text-white">Mira Fixa</div>
            <div
              className={`text-[11px] font-semibold ${
                enabled ? 'text-[#4ade80]' : 'text-[#9c87c4]'
              }`}
            >
              {enabled ? 'Ativada na tela' : 'Desativada'}
            </div>
          </div>
          <NeonSwitch
            checked={enabled}
            label="Ativar ou desativar Mira Fixa na tela"
            onChange={onToggleEnabled}
          />
          {enabled && (
            <button
              type="button"
              onClick={onDisableAndClose}
              title="Fechar mira completamente"
              aria-label="Fechar mira completamente"
              className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-2 text-rose-200 hover:bg-rose-900/60"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Main 2-Column Studio matching reference layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left Column: Live FPS Preview + Color Swatch Bar */}
        <div className="space-y-4 lg:col-span-5">
          {/* Preview Box */}
          <div className="sapekas-surface overflow-hidden rounded-[24px] p-3">
            <div
              className={`relative aspect-[4/3] w-full overflow-hidden rounded-[18px] border border-[var(--border-subtle)] ${previewSurfaceClass}`}
            >
              {previewBg === 'mapa' && !mapImgErr && (
                <img
                  src={fpsMapBackdrop}
                  alt="Mapa FPS para teste de contraste da mira"
                  referrerPolicy="no-referrer"
                  onError={() => setMapImgErr(true)}
                  className="h-full w-full object-cover brightness-90"
                />
              )}

              {/* Subtle top controls inside preview */}
              <div className="absolute left-3 top-3 right-3 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-black/65 px-2.5 py-1.5 text-[11px] font-medium text-white backdrop-blur-xs">
                  <Eye className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
                  <span>Pré-visualização</span>
                </div>

                <div className="flex items-center gap-1">
                  {(['mapa', 'escuro', 'cinza', 'claro'] as const).map((bg) => (
                    <button
                      key={bg}
                      type="button"
                      onClick={() => setPreviewBg(bg)}
                      aria-pressed={previewBg === bg}
                      className={`rounded-lg px-2 py-1 text-[10px] font-semibold capitalize backdrop-blur-xs transition-colors ${
                        previewBg === bg
                          ? 'bg-[#8b2cf5] text-white'
                          : 'bg-black/55 text-white/80 hover:bg-black/75'
                      }`}
                    >
                      {bg}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setFullscreenPreview(true)}
                    aria-label="Ampliar pré-visualização da mira"
                    className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/60 text-white hover:bg-black/80 backdrop-blur-xs"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Centered Live Crosshair */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div
                  style={{
                    transform: `translate(${config.offsetX}px, ${config.offsetY}px)`,
                  }}
                >
                  <CrosshairSvg config={config} canvasSize={140} />
                </div>
              </div>
            </div>
          </div>

          {/* Quick Color Swatch Strip (matching screenshot below preview) */}
          <div className="sapekas-surface rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Cor da Mira</span>
              <span className="font-mono text-[11px] uppercase text-[var(--accent-soft)]">
                {config.color}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {CROSSHAIR_SWATCHES.map((swatch) => {
                const selected = config.color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => {
                      onChangeConfig({ color: swatch.hex });
                      setHexDraft(swatch.hex);
                    }}
                    aria-label={`Cor ${swatch.name}`}
                    aria-pressed={selected}
                    title={swatch.name}
                    style={{ backgroundColor: swatch.hex }}
                    className={`h-8 w-8 rounded-xl border-2 transition-transform hover:scale-105 ${
                      selected
                        ? 'border-white ring-2 ring-[#a855f7] scale-105'
                        : 'border-black/30'
                    }`}
                  />
                );
              })}

              {/* Custom color picker */}
              <label
                title="Escolher cor personalizada"
                className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--border-strong)] bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)] hover:scale-105 transition-transform"
              >
                <span className="sr-only">Cor personalizada</span>
                <input
                  type="color"
                  value={config.color}
                  onChange={(e) => {
                    onChangeConfig({ color: e.target.value });
                    setHexDraft(e.target.value);
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: 5-Tab Editor Panel */}
        <section className="sapekas-surface rounded-[24px] p-5 sm:p-6 lg:col-span-7 space-y-5">
          {/* 5 Tabs matching screenshot: Estilo | Cor | Tamanho | Espessura | Avançado */}
          <div
            role="tablist"
            aria-label="Categorias de edição da mira"
            className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] pb-3"
          >
            {(
              [
                ['estilo', 'Estilo', <Crosshair key="i1" className="h-3.5 w-3.5" aria-hidden="true" />],
                ['cor', 'Cor', <Droplet key="i2" className="h-3.5 w-3.5" aria-hidden="true" />],
                ['tamanho', 'Tamanho', <Maximize2 key="i3" className="h-3.5 w-3.5" aria-hidden="true" />],
                ['espessura', 'Espessura', <Sliders key="i4" className="h-3.5 w-3.5" aria-hidden="true" />],
                ['avancado', 'Avançado', <Sparkles key="i5" className="h-3.5 w-3.5" aria-hidden="true" />],
              ] as const
            ).map(([id, label, icon]) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--action-bg)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB: ESTILO (default — includes 6 style cards + core sliders like reference) */}
          {activeTab === 'estilo' && (
            <div className="space-y-5">
              <div>
                <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                  Estilo da Mira
                </div>
                <div
                  role="radiogroup"
                  aria-label="Estilo da mira"
                  className="grid grid-cols-3 gap-2.5 sm:grid-cols-6"
                >
                  {STYLE_ORDER.map((styleId) => {
                    const active = config.style === styleId;
                    const miniCfg: CrosshairConfig = {
                      ...DEFAULT_CROSSHAIR_CONFIG,
                      style: styleId,
                      color: active ? config.color : '#d8b4fe',
                      size: 8,
                      thickness: 2,
                      gap: 4,
                      dotSize: 3,
                      outline: false,
                    };
                    return (
                      <button
                        key={styleId}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={CROSSHAIR_STYLE_LABELS[styleId]}
                        title={CROSSHAIR_STYLE_LABELS[styleId]}
                        onClick={() => onChangeConfig({ style: styleId })}
                        className={`flex flex-col items-center justify-center rounded-2xl border p-2.5 transition-colors ${
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-inset)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <CrosshairSvg config={miniCfg} canvasSize={40} />
                        <span className="mt-1 text-[10px] font-medium text-[var(--text-secondary)] truncate max-w-full">
                          {styleId === 'dot'
                            ? 'Ponto'
                            : styleId === 'cross'
                            ? 'Cruz'
                            : styleId === 'cross-dot'
                            ? 'Cruz+Pt'
                            : styleId === 'x'
                            ? 'X'
                            : styleId === 'circle-dot'
                            ? 'Círculo'
                            : 'Box'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Primary 3 Sliders right below style grid (matching screenshot) */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ch-size" className="font-semibold text-[var(--text-primary)]">
                      Tamanho
                    </label>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                      {config.size} px
                    </span>
                  </div>
                  <input
                    id="ch-size"
                    type="range"
                    min={2}
                    max={40}
                    step={1}
                    value={config.size}
                    onChange={(e) => onChangeConfig({ size: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="ch-thickness"
                      className="font-semibold text-[var(--text-primary)]"
                    >
                      Espessura
                    </label>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                      {config.thickness} px
                    </span>
                  </div>
                  <input
                    id="ch-thickness"
                    type="range"
                    min={1}
                    max={8}
                    step={1}
                    value={config.thickness}
                    onChange={(e) => onChangeConfig({ thickness: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ch-gap" className="font-semibold text-[var(--text-primary)]">
                      Espaçamento
                    </label>
                    <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-2.5 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                      {config.gap} px
                    </span>
                  </div>
                  <input
                    id="ch-gap"
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={config.gap}
                    onChange={(e) => onChangeConfig({ gap: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB: COR */}
          {activeTab === 'cor' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="ch-hex-input"
                    className="block text-xs font-semibold text-[var(--text-primary)]"
                  >
                    Código Hexadecimal
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="ch-hex-input"
                      type="text"
                      value={hexDraft}
                      onChange={(e) => {
                        setHexDraft(e.target.value);
                        if (/^#?[0-9a-fA-F]{6}$/.test(e.target.value.trim())) {
                          onChangeConfig({ color: normalizeHexColor(e.target.value) });
                        }
                      }}
                      placeholder="#facc15"
                      className="h-10 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 font-mono text-xs uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <input
                      type="color"
                      aria-label="Selecionar cor da mira"
                      value={config.color}
                      onChange={(e) => {
                        onChangeConfig({ color: e.target.value });
                        setHexDraft(e.target.value);
                      }}
                      className="h-10 w-12 cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-transparent"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor="ch-opacity"
                      className="font-semibold text-[var(--text-primary)]"
                    >
                      Opacidade
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-[var(--accent-soft)]">
                      {config.opacity}%
                    </span>
                  </div>
                  <input
                    id="ch-opacity"
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={config.opacity}
                    onChange={(e) => onChangeConfig({ opacity: Number(e.target.value) })}
                    className="mt-3 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>
              </div>

              <div className="sapekas-inset flex items-center justify-between gap-4 rounded-2xl p-4">
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Contorno Preto (Alto Contraste)
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Mantém a mira visível mesmo em áreas claras ou flashes de luz.
                  </p>
                </div>
                <NeonSwitch
                  checked={config.outline}
                  label="Alternar contorno preto da mira"
                  onChange={() => onChangeConfig({ outline: !config.outline })}
                />
              </div>
            </div>
          )}

          {/* TAB: TAMANHO */}
          {activeTab === 'tamanho' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="ch-size-2" className="font-semibold text-[var(--text-primary)]">
                    Comprimento / Raio da Mira
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                    {config.size} px
                  </span>
                </div>
                <input
                  id="ch-size-2"
                  type="range"
                  min={2}
                  max={40}
                  step={1}
                  value={config.size}
                  onChange={(e) => onChangeConfig({ size: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="ch-gap-2" className="font-semibold text-[var(--text-primary)]">
                    Abertura Central (Gap)
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                    {config.gap} px
                  </span>
                </div>
                <input
                  id="ch-gap-2"
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={config.gap}
                  onChange={(e) => onChangeConfig({ gap: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>

              <div className="sapekas-inset rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Ponto Central
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Adiciona ou remove o pontinho exato no pixel central.
                    </p>
                  </div>
                  <NeonSwitch
                    checked={config.centerDot}
                    label="Alternar ponto central da mira"
                    onChange={() => onChangeConfig({ centerDot: !config.centerDot })}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ch-dot-size" className="text-[var(--text-secondary)]">
                      Tamanho do Ponto
                    </label>
                    <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                      {config.dotSize} px
                    </span>
                  </div>
                  <input
                    id="ch-dot-size"
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={config.dotSize}
                    onChange={(e) => onChangeConfig({ dotSize: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB: ESPESSURA */}
          {activeTab === 'espessura' && (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="ch-thick-2"
                    className="font-semibold text-[var(--text-primary)]"
                  >
                    Espessura das Linhas
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                    {config.thickness} px
                  </span>
                </div>
                <input
                  id="ch-thick-2"
                  type="range"
                  min={1}
                  max={8}
                  step={1}
                  value={config.thickness}
                  onChange={(e) => onChangeConfig({ thickness: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="ch-outline-w"
                    className="font-semibold text-[var(--text-primary)]"
                  >
                    Espessura do Contorno Preto
                  </label>
                  <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                    {config.outline ? `${config.outlineWidth} px` : 'Desativado'}
                  </span>
                </div>
                <input
                  id="ch-outline-w"
                  type="range"
                  min={1}
                  max={3}
                  step={1}
                  disabled={!config.outline}
                  value={config.outlineWidth}
                  onChange={(e) => onChangeConfig({ outlineWidth: Number(e.target.value) })}
                  className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer disabled:opacity-40"
                />
              </div>
            </div>
          )}

          {/* TAB: AVANÇADO */}
          {activeTab === 'avancado' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ch-offx" className="font-semibold text-[var(--text-primary)]">
                      Ajuste Horizontal (X)
                    </label>
                    <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                      {config.offsetX > 0 ? `+${config.offsetX}` : config.offsetX} px
                    </span>
                  </div>
                  <input
                    id="ch-offx"
                    type="range"
                    min={-30}
                    max={30}
                    step={1}
                    value={config.offsetX}
                    onChange={(e) => onChangeConfig({ offsetX: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="ch-offy" className="font-semibold text-[var(--text-primary)]">
                      Ajuste Vertical (Y)
                    </label>
                    <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                      {config.offsetY > 0 ? `+${config.offsetY}` : config.offsetY} px
                    </span>
                  </div>
                  <input
                    id="ch-offy"
                    type="range"
                    min={-30}
                    max={30}
                    step={1}
                    value={config.offsetY}
                    onChange={(e) => onChangeConfig({ offsetY: Number(e.target.value) })}
                    className="mt-2 w-full accent-[var(--accent-primary)] cursor-pointer"
                  />
                </div>
              </div>

              {(config.offsetX !== 0 || config.offsetY !== 0) && (
                <button
                  type="button"
                  onClick={() => onChangeConfig({ offsetX: 0, offsetY: 0 })}
                  className="sapekas-btn-ghost rounded-xl px-3 py-1.5 text-xs font-medium"
                >
                  Recentralizar (0, 0)
                </button>
              )}

              <div>
                <label
                  htmlFor="ch-hotkey-select"
                  className="block text-xs font-semibold text-[var(--text-primary)]"
                >
                  Tecla de atalho global (Mostrar / Esconder Mira)
                </label>
                <select
                  id="ch-hotkey-select"
                  value={config.hotkey ?? 'F8'}
                  onChange={(e) => onChangeConfig({ hotkey: e.target.value as CrosshairHotkey })}
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {CROSSHAIR_HOTKEY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Funciona mesmo dentro do jogo ou com o painel minimizado no aplicativo desktop Windows.
                </p>
              </div>

              <div className="sapekas-inset rounded-2xl p-4 text-xs leading-relaxed text-[var(--text-secondary)] space-y-2">
                <div className="font-semibold text-[var(--text-primary)]">
                  Funcionamento do Overlay Transparente TopMost
                </div>
                <p>
                  No aplicativo Windows (<span className="font-mono text-[var(--text-primary)]">SapekasOptimizer.exe</span>), a mira abre como janela nativa transparente sem bordas, sempre no topo, <em>click-through</em> e fixa no centro exato da tela.
                </p>
                <p>
                  Observação: jogos em tela cheia exclusiva podem bloquear overlays externos; use <strong>Janela sem Bordas (Borderless)</strong> para visibilidade permanente diretamente pela janela integrada do aplicativo.
                </p>
              </div>
            </div>
          )}

          {/* Inline Save Preset Form */}
          {showSaveForm && (
            <form
              onSubmit={handleSaveSubmit}
              className="sapekas-inset flex flex-wrap items-center gap-2 rounded-2xl p-3"
            >
              <label htmlFor="ch-preset-name" className="sr-only">
                Nome do preset de mira
              </label>
              <input
                id="ch-preset-name"
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Nome da mira (ex: Meu Pontinho FiveM)"
                className="h-9 flex-1 min-w-[180px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!presetName.trim()}
                className="sapekas-btn-primary rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40"
              >
                Salvar agora
              </button>
              <button
                type="button"
                onClick={() => setShowSaveForm(false)}
                className="sapekas-btn-ghost rounded-xl px-3 py-2 text-xs"
              >
                Cancelar
              </button>
            </form>
          )}
        </section>
      </div>

      {/* Bottom 4-Button Action Bar matching screenshot */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={onEnableAndApply}
          className="sapekas-btn-primary inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-bold whitespace-nowrap"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{enabled ? 'Mira Aplicada' : 'Aplicar Mira'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onResetConfig();
            setHexDraft(DEFAULT_CROSSHAIR_CONFIG.color);
          }}
          className="sapekas-btn-ghost inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold whitespace-nowrap"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Redefinir</span>
        </button>

        <button
          type="button"
          onClick={() => setShowSaveForm((v) => !v)}
          className="sapekas-btn-ghost inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-xs font-semibold whitespace-nowrap"
        >
          <Star className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
          <span>Salvar Preset</span>
        </button>

        <button
          type="button"
          onClick={() => void handleDownloadWindowsOverlayExe()}
          disabled={downloadingExe}
          className="sapekas-btn-ghost inline-flex h-12 items-center justify-center gap-2 rounded-2xl border-[var(--border-strong)] px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
        >
          <Download className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
          <span>{downloadingExe ? 'Gerando .EXE…' : 'Baixar Mira Fixa (.exe)'}</span>
        </button>
      </section>

      {/* Minhas Miras (Presets) */}
      <section aria-label="Minhas Miras salvas" className="sapekas-surface rounded-[24px] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
              Minhas Miras
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
              Presets prontos e salvos ({allPresets.length})
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {allPresets.map((preset) => (
            <div
              key={preset.id}
              className="sapekas-inset flex flex-col justify-between rounded-2xl p-3.5"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[#090512]">
                  <CrosshairSvg config={preset.config} canvasSize={44} scale={0.75} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                    {preset.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {CROSSHAIR_STYLE_LABELS[preset.config.style]} · {preset.config.size}px
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onLoadPreset(preset);
                    setHexDraft(preset.config.color);
                  }}
                  className="sapekas-btn-ghost flex-1 rounded-xl py-1.5 text-xs font-semibold"
                >
                  Usar mira
                </button>
                {preset.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeletePreset(preset.id)}
                    aria-label={`Excluir preset ${preset.name}`}
                    className="sapekas-btn-ghost rounded-xl p-1.5 text-[var(--status-err)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Fullscreen Preview Modal */}
      {fullscreenPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pré-visualização em tela cheia da mira"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="relative h-[80vh] w-full max-w-5xl overflow-hidden rounded-[24px] border border-[#4c2889] bg-[#10071e]">
            {previewBg === 'mapa' && !mapImgErr ? (
              <img
                src={fpsMapBackdrop}
                alt="Pré-visualização ampliada do mapa FPS"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`h-full w-full ${previewSurfaceClass}`} />
            )}

            <button
              type="button"
              onClick={() => setFullscreenPreview(false)}
              aria-label="Fechar tela cheia"
              className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-xl bg-black/75 px-3 py-2 text-xs font-semibold text-white hover:bg-black"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Fechar</span>
            </button>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                style={{
                  transform: `translate(${config.offsetX}px, ${config.offsetY}px)`,
                }}
              >
                <CrosshairSvg config={config} canvasSize={180} />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
