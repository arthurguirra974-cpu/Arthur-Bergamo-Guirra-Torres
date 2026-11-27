import { Info } from 'lucide-react';
import { useState } from 'react';
import promoFpsImg from '../../assets/images/sapekas_promo_fps_1795696734509.jpg';
import type { TelemetryPoint } from '../../types/sapekas';

interface BenchmarkViewProps {
  history: TelemetryPoint[];
}

export function BenchmarkView({ history }: BenchmarkViewProps) {
  const [bannerErr, setBannerErr] = useState(false);
  const latest = history[history.length - 1] ?? {
    timeLabel: '00:00:00',
    cpuPct: 0,
    ramPct: 0,
    diskPct: 0,
    tempC: 0,
    pingMs: 0,
  };

  const width = 640;
  const height = 200;
  const padX = 12;
  const padY = 16;

  const buildPath = (selector: (pt: TelemetryPoint) => number) => {
    if (history.length < 2) return '';
    return history
      .map((pt, idx) => {
        const x =
          padX + (idx / Math.max(1, history.length - 1)) * (width - padX * 2);
        const val = Math.max(0, Math.min(100, selector(pt)));
        const y = height - padY - (val / 100) * (height - padY * 2);
        return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const cpuPath = buildPath((p) => p.cpuPct);
  const ramPath = buildPath((p) => p.ramPct);

  return (
    <div className="space-y-6">
      {/* Royal Purple Telemetry Banner */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-7">
        {!bannerErr && (
          <img
            src={promoFpsImg}
            alt="Prisma óptico e monitor de alta taxa de quadros"
            referrerPolicy="no-referrer"
            onError={() => setBannerErr(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-55 mix-blend-luminosity select-none"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#10071e] via-[#10071e]/90 to-[#4c1d95]/35"
        />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c084fc]">
              Monitoramento Contínuo · Intervalo 1s
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Benchmark e Telemetria (1s)
            </h1>
            <p className="mt-1.5 text-sm text-[#bcaad9]">
              Acompanhe CPU, RAM, Disco, Temperatura e Latência de Rede em tempo real. Métricas que exigem hook em jogo exibem N/D.
            </p>
          </div>

          {/* Minimalist live equalizer */}
          <div className="flex items-end gap-1.5 h-8" aria-hidden="true">
            {[0, 0.2, 0.4, 0.15, 0.35].map((delay, i) => (
              <span
                key={i}
                className="anim-eq w-1.5 h-full rounded-full bg-gradient-to-t from-[#8b2cf5] to-[#f42b92]"
                style={{ animationDelay: `${delay}s` }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Live readout grid */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">CPU</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {latest.cpuPct}%
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">RAM</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {latest.ramPct}%
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">Disco</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {latest.diskPct}%
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">Temperatura</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
            {latest.tempC}°C
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">Latência Rede</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--status-ok)]">
            {latest.pingMs} ms
          </div>
        </div>
        <div className="sapekas-surface rounded-[20px] p-4">
          <div className="text-xs text-[var(--text-muted)]">GPU Clock / FPS</div>
          <div
            className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--text-muted)]"
            title="Depende de contadores de driver ou overlay/hook no jogo."
          >
            N/D
          </div>
        </div>
      </div>

      {/* Dual-channel SVG live graph */}
      <section className="sapekas-surface rounded-[24px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Histórico em Tempo Real (últimos {history.length}s)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Atualização contínua a cada 1 segundo
            </p>
          </div>

          <div className="flex items-center gap-5 text-xs">
            <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
              <span
                className="h-2 w-4 rounded-full bg-[var(--accent-primary)]"
                aria-hidden="true"
              />
              <span>CPU (%)</span>
            </span>
            <span className="inline-flex items-center gap-2 text-[var(--text-secondary)]">
              <span
                className="h-2 w-4 rounded-full bg-[var(--accent-magenta)]"
                aria-hidden="true"
              />
              <span>RAM (%)</span>
            </span>
          </div>
        </div>

        <div className="sapekas-inset mt-4 overflow-hidden rounded-2xl p-3">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-52 w-full"
            role="img"
            aria-label={`Gráfico de uso em tempo real: CPU ${latest.cpuPct}%, RAM ${latest.ramPct}%`}
          >
            {[25, 50, 75].map((pct) => {
              const y = height - padY - (pct / 100) * (height - padY * 2);
              return (
                <line
                  key={pct}
                  x1={padX}
                  y1={y}
                  x2={width - padX}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              );
            })}

            {ramPath && (
              <path
                d={ramPath}
                fill="none"
                stroke="var(--accent-magenta)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
            )}
            {cpuPath && (
              <path
                d={cpuPath}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            )}
          </svg>
        </div>

        <div className="sapekas-inset mt-4 flex items-start gap-2.5 rounded-xl p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-primary)]"
            aria-hidden="true"
          />
          <p>
            <span className="font-semibold text-[var(--text-primary)]">
              Por que GPU Clock e FPS aparecem como N/D?
            </span>{' '}
            Leitura real de uso/clock da GPU e contador de FPS exigem APIs proprietárias de driver (NVAPI/ADL) ou injeção de overlay no processo do jogo — deixamos como{' '}
            <span className="font-mono text-[var(--text-primary)]">N/D</span>{' '}
            intencionalmente em vez de inventar números.
          </p>
        </div>
      </section>
    </div>
  );
}
