import { Activity, Keyboard, Monitor, Mouse, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { MouseProfile, TweakApplyState } from '../../types/sapekas';
import {
  calculateEffectiveMouseSensitivity,
  computePollingRateMetrics,
} from '../../utils/sapekas';
import {
  AnimatedInputDevicePreview,
  type InputDeviceTab,
} from './DeviceIllustrations';
import { NeonSwitch } from './NeonSwitch';

interface MouseViewProps {
  mouse1to1State: TweakApplyState;
  onToggleMouse1to1: () => void;
  profiles: MouseProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onUpdateActiveProfile: (patch: Partial<MouseProfile>) => void;
  onCreateProfile: (name: string) => void;
  onDeleteProfile: (id: string) => void;
}

export function MouseView({
  mouse1to1State,
  onToggleMouse1to1,
  profiles,
  activeProfileId,
  onSelectProfile,
  onUpdateActiveProfile,
  onCreateProfile,
  onDeleteProfile,
}: MouseViewProps) {
  const [deviceTab, setDeviceTab] = useState<InputDeviceTab>('mouse');
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [testHits, setTestHits] = useState(0);
  const [targetPos, setTargetPos] = useState({ x: 50, y: 50 });

  // Live Mouse Polling Rate (Hz) measurer
  const [pollingActive, setPollingActive] = useState(false);
  const [pollingHz, setPollingHz] = useState(0);
  const [pollingPeakHz, setPollingPeakHz] = useState(0);
  const [pollingIntervalMs, setPollingIntervalMs] = useState(0);
  const [pollingSamples, setPollingSamples] = useState(0);
  const pollingBufferRef = useRef<number[]>([]);

  useEffect(() => {
    if (!pollingActive) return;
    const stopTimer = window.setTimeout(() => {
      setPollingActive(false);
    }, 6000);
    return () => window.clearTimeout(stopTimer);
  }, [pollingActive]);

  const handleTogglePollingTest = () => {
    if (pollingActive) {
      setPollingActive(false);
      return;
    }
    pollingBufferRef.current = [];
    setPollingHz(0);
    setPollingPeakHz(0);
    setPollingIntervalMs(0);
    setPollingSamples(0);
    setPollingActive(true);
  };

  const handlePollingPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pollingActive) return;
    const nativeEvt = e.nativeEvent as globalThis.PointerEvent & {
      getCoalescedEvents?: () => globalThis.PointerEvent[];
    };
    const coalesced =
      typeof nativeEvt.getCoalescedEvents === 'function'
        ? nativeEvt.getCoalescedEvents()
        : [];
    const buf = pollingBufferRef.current;
    if (coalesced.length > 0) {
      for (const item of coalesced) {
        buf.push(item.timeStamp || performance.now());
      }
    } else {
      buf.push(e.timeStamp || performance.now());
    }
    if (buf.length > 160) {
      buf.splice(0, buf.length - 160);
    }
    const metrics = computePollingRateMetrics(buf);
    setPollingHz(metrics.hz);
    setPollingIntervalMs(metrics.avgIntervalMs);
    setPollingSamples(metrics.samples);
    if (metrics.hz > 0) {
      setPollingPeakHz((prev) => Math.max(prev, metrics.hz));
    }
  };

  const active =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const calc = calculateEffectiveMouseSensitivity(active.sensX, active.sensY);

  const handleAddProfile = (e: FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      setNameError('Informe um nome para o perfil de mouse.');
      return;
    }
    onCreateProfile(newName.trim());
    setNewName('');
    setNameError(null);
  };

  const handleHitTarget = () => {
    setTestHits((h) => h + 1);
    setTargetPos({
      x: 15 + ((testHits * 29 + 17) % 70),
      y: 20 + ((testHits * 43 + 11) % 60),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Periféricos & Input Lag
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Mouse e Resposta 1:1
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Configure perfis de sensibilidade persistidos localmente e ative o tweak real de remoção de aceleração do Windows.
          </p>
        </div>

        {/* Device selector tabs */}
        <div
          className="sapekas-surface flex items-center gap-1 rounded-xl p-1"
          role="tablist"
          aria-label="Visualizar dispositivo de entrada"
        >
          {(
            [
              ['mouse', 'Mouse', <Mouse key="m" className="h-3.5 w-3.5" aria-hidden="true" />],
              ['keyboard', 'Teclado', <Keyboard key="k" className="h-3.5 w-3.5" aria-hidden="true" />],
              ['monitor', 'Monitor', <Monitor key="d" className="h-3.5 w-3.5" aria-hidden="true" />],
            ] as const
          ).map(([id, label, icon]) => {
            const selected = deviceTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setDeviceTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'sapekas-btn-primary'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {icon}
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mouse 1:1 Real Tweak Card */}
      <section className="sapekas-surface flex flex-wrap items-center justify-between gap-4 rounded-[22px] p-5">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Precisão do Mouse 1:1 (Sem Aceleração)
            </h2>
            <span
              className={`text-xs font-medium ${
                mouse1to1State === 'applied'
                  ? 'text-[var(--status-ok)]'
                  : mouse1to1State === 'pending'
                  ? 'text-[var(--status-warn)]'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              ·{' '}
              {mouse1to1State === 'applied'
                ? 'Aplicado'
                : mouse1to1State === 'pending'
                ? 'Pendente…'
                : 'Não aplicado'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Desativa a aceleração artificial do ponteiro no Windows para movimento linear 1:1 imediato com seu mouse.
          </p>
        </div>

        <NeonSwitch
          checked={mouse1to1State === 'applied'}
          pending={mouse1to1State === 'pending'}
          label="Alternar Precisão do Mouse 1:1"
          onChange={onToggleMouse1to1}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Animated Monochrome Device Preview + Quick Target Pad */}
        <div className="space-y-6 lg:col-span-5">
          <AnimatedInputDevicePreview
            device={deviceTab}
            mouse1to1Active={mouse1to1State === 'applied'}
            dpi={active.dpi}
          />

          <section className="sapekas-surface flex flex-col justify-between rounded-[24px] p-5">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Teste Rápido de Ponteiro
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--text-primary)]">
                  {testHits} acertos
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Clique nos alvos para testar consistência de cliques e resposta do cursor.
              </p>
            </div>

            <div className="sapekas-inset relative my-4 h-36 overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={handleHitTarget}
                aria-label="Alvo de teste de precisão do mouse"
                style={{
                  left: `${targetPos.x}%`,
                  top: `${targetPos.y}%`,
                }}
                className="sapekas-btn-primary absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--border-strong)] transition-all duration-150 hover:scale-110"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Sem filtros artificiais de curva</span>
              <button
                type="button"
                onClick={() => setTestHits(0)}
                className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Zerar contador
              </button>
            </div>
          </section>

          {/* Live Mouse Polling Rate (Hz) Measurer */}
          <section className="sapekas-surface rounded-[24px] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--accent-soft)]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Medidor de Polling Rate (Hz)
                </h2>
              </div>
              <button
                type="button"
                onClick={handleTogglePollingTest}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  pollingActive ? 'sapekas-btn-ghost' : 'sapekas-btn-primary'
                }`}
              >
                {pollingActive ? 'Parar Teste' : 'Iniciar Teste (6s)'}
              </button>
            </div>

            <div
              onPointerMove={handlePollingPointerMove}
              className={`sapekas-inset flex h-28 select-none flex-col items-center justify-center rounded-2xl border-dashed text-center transition-colors ${
                pollingActive
                  ? 'border-[var(--accent-soft)] bg-[var(--bg-elevated)] cursor-crosshair'
                  : 'border-[var(--border-subtle)]'
              }`}
            >
              <div className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {pollingHz > 0 ? `${pollingHz} Hz` : '-- Hz'}
              </div>
              <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {pollingActive
                  ? 'Movimente o mouse em círculos rápidos dentro desta área…'
                  : 'Clique em "Iniciar Teste" e mova o mouse aqui'}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center font-mono text-[11px] tabular-nums">
              <div className="sapekas-inset rounded-xl py-2">
                <div className="text-[var(--text-muted)]">Pico</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {pollingPeakHz} Hz
                </div>
              </div>
              <div className="sapekas-inset rounded-xl py-2">
                <div className="text-[var(--text-muted)]">Intervalo</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {pollingIntervalMs} ms
                </div>
              </div>
              <div className="sapekas-inset rounded-xl py-2">
                <div className="text-[var(--text-muted)]">Amostras</div>
                <div className="font-semibold text-[var(--text-primary)]">
                  {pollingSamples}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Sensitivity X/Y editor */}
        <section className="sapekas-surface space-y-5 rounded-[24px] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Perfis de Sensibilidade ({profiles.length})
            </h2>
            <span className="font-mono text-xs text-[var(--text-secondary)]">
              Escala Windows: {calc.windowsPointerLevel}/20 · eDPI{' '}
              {Math.round(active.dpi * calc.effective)}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {profiles.map((prof) => {
              const isSelected = prof.id === active.id;
              return (
                <div key={prof.id} className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onSelectProfile(prof.id)}
                    aria-pressed={isSelected}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'sapekas-btn-primary'
                        : 'sapekas-btn-ghost'
                    }`}
                  >
                    {prof.name}
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteProfile(prof.id)}
                      aria-label={`Excluir perfil de mouse ${prof.name}`}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--status-err)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Sliders */}
          <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="mouse-dpi" className="text-[var(--text-secondary)]">
                  DPI do Sensor (Referência)
                </label>
                <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                  {active.dpi} DPI
                </span>
              </div>
              <input
                id="mouse-dpi"
                type="range"
                min={400}
                max={3200}
                step={100}
                value={active.dpi}
                onChange={(e) => onUpdateActiveProfile({ dpi: Number(e.target.value) })}
                className="mt-2 w-full accent-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="mouse-sens-x" className="text-[var(--text-secondary)]">
                    Sensibilidade Eixo X
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {active.sensX.toFixed(2)}
                  </span>
                </div>
                <input
                  id="mouse-sens-x"
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.05}
                  value={active.sensX}
                  onChange={(e) =>
                    onUpdateActiveProfile({ sensX: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-[var(--text-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="mouse-sens-y" className="text-[var(--text-secondary)]">
                    Sensibilidade Eixo Y
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {active.sensY.toFixed(2)}
                  </span>
                </div>
                <input
                  id="mouse-sens-y"
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.05}
                  value={active.sensY}
                  onChange={(e) =>
                    onUpdateActiveProfile({ sensY: Number(e.target.value) })
                  }
                  className="mt-2 w-full accent-[var(--text-primary)]"
                />
              </div>
            </div>

            <p className="sapekas-inset rounded-xl p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">
                Nota técnica honesta:
              </span>{' '}
              {calc.isAveraged
                ? `O Windows não expõe sensibilidade nativa independente para eixos X/Y no desktop — o perfil exportado aplica a média efetiva (${calc.effective.toFixed(2)}, nível ${calc.windowsPointerLevel}/20).`
                : `Eixos X e Y sincronizados em ${calc.effective.toFixed(2)} (nível ${calc.windowsPointerLevel}/20 no Windows).`}
            </p>
          </div>

          {/* Add new mouse profile */}
          <form
            onSubmit={handleAddProfile}
            className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4"
          >
            <label htmlFor="new-mouse-profile" className="sr-only">
              Nome do novo perfil de mouse
            </label>
            <input
              id="new-mouse-profile"
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setNameError(null);
              }}
              placeholder="Novo perfil (ex.: Valorant 800 DPI)"
              className="sapekas-inset min-w-[200px] flex-1 rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            <button
              type="submit"
              className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salvar Perfil</span>
            </button>
            {nameError && (
              <p role="alert" className="w-full text-xs text-[var(--status-err)]">
                {nameError}
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
