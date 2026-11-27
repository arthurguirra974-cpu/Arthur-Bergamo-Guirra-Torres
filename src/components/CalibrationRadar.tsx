import { useState } from 'react';
import type { ImpactMetrics } from '../types/optimizer';

interface CalibrationRadarProps {
  metrics: ImpactMetrics;
}

interface AxisSpec {
  id: 'latency' | 'graphics' | 'memory' | 'privacy';
  label: string;
  shortLabel: string;
  angleDeg: number;
  value: number;
  baseline: number;
  detail: string;
}

export function CalibrationRadar({ metrics }: CalibrationRadarProps) {
  const [focusedAxis, setFocusedAxis] = useState<AxisSpec['id'] | null>(null);

  const axes: AxisSpec[] = [
    {
      id: 'latency',
      label: 'Latência e Resposta',
      shortLabel: 'Latência',
      angleDeg: -90,
      value: metrics.latencyScore,
      baseline: 22,
      detail: 'Escalonador de CPU, pilha TCP, DNS e taxa de resposta de entrada.',
    },
    {
      id: 'graphics',
      label: 'GPU e Quadros',
      shortLabel: 'GPU / FPS',
      angleDeg: 0,
      value: metrics.graphicsScore,
      baseline: 20,
      detail: 'Agendamento de GPU, Modo Jogo, remoção de GameDVR e transparências.',
    },
    {
      id: 'memory',
      label: 'Memória e Disco',
      shortLabel: 'RAM / SSD',
      angleDeg: 90,
      value: metrics.memoryScore,
      baseline: 25,
      detail: 'Limpeza de temporários, TRIM NVMe, escritas NTFS e folga de RAM.',
    },
    {
      id: 'privacy',
      label: 'Privacidade e Ruído',
      shortLabel: 'Privacidade',
      angleDeg: 180,
      value: metrics.privacyScore,
      baseline: 18,
      detail: 'Redução de telemetria, serviços em segundo plano e ID de anúncios.',
    },
  ];

  const cx = 170;
  const cy = 148;
  const maxR = 96;
  const rings = [0.25, 0.5, 0.75, 1];

  const pointAt = (angleDeg: number, pct: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const r = (Math.max(8, pct) / 100) * maxR;
    return {
      x: cx + Math.cos(rad) * r,
      y: cy + Math.sin(rad) * r,
    };
  };

  const baselinePolygon = axes
    .map((a) => {
      const p = pointAt(a.angleDeg, a.baseline);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const targetPolygon = axes
    .map((a) => {
      const p = pointAt(a.angleDeg, Math.max(a.baseline, a.value));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const activeInfo = axes.find((a) => a.id === focusedAxis) ?? axes[0];

  return (
    <section
      aria-label="Radar de Calibração de Desempenho"
      className="flex flex-col justify-between rounded-xl border border-[#DDE2EA] bg-white p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#111318]">
            Perfil de Calibração
          </h2>
          <p className="mt-1 text-sm text-[#525A6B]">
            Projeção relativa aos {metrics.totalCount} módulos disponíveis na bancada.
          </p>
        </div>
        <div className="text-right">
          <div className="font-mono text-2xl font-semibold tabular-nums text-[#111318]">
            {metrics.overallGainPct}
            <span className="ml-0.5 text-sm font-normal text-[#64748B]">%</span>
          </div>
          <div className="text-xs text-[#64748B]">Cobertura total</div>
        </div>
      </div>

      <div className="my-4 flex items-center justify-center">
        <svg
          viewBox="0 0 340 296"
          className="h-[248px] w-full max-w-[340px]"
          role="img"
          aria-label={`Radar de calibração: Latência ${metrics.latencyScore}%, GPU ${metrics.graphicsScore}%, Memória ${metrics.memoryScore}%, Privacidade ${metrics.privacyScore}%`}
        >
          {/* Concentric calibration rings */}
          {rings.map((ratio) => {
            const pts = axes
              .map((a) => {
                const p = pointAt(a.angleDeg, ratio * 100);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polygon
                key={ratio}
                points={pts}
                fill="none"
                stroke="#E2E6EC"
                strokeWidth="1"
              />
            );
          })}

          {/* Crosshair axes */}
          {axes.map((a) => {
            const end = pointAt(a.angleDeg, 100);
            return (
              <line
                key={a.id}
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="#DDE2EA"
                strokeWidth="1"
              />
            );
          })}

          {/* Baseline system polygon */}
          <polygon
            points={baselinePolygon}
            fill="rgba(100, 116, 139, 0.12)"
            stroke="#94A3B8"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />

          {/* Calibrated target polygon */}
          <polygon
            points={targetPolygon}
            fill="rgba(29, 78, 216, 0.14)"
            stroke="#1D4ED8"
            strokeWidth="2"
            className="transition-all duration-200"
          />

          {/* Interactive vertices */}
          {axes.map((a) => {
            const p = pointAt(a.angleDeg, Math.max(a.baseline, a.value));
            const isSelected = activeInfo.id === a.id;
            return (
              <circle
                key={a.id}
                cx={p.x}
                cy={p.y}
                r={isSelected ? 5.5 : 4}
                fill={isSelected ? '#1D4ED8' : '#FFFFFF'}
                stroke="#1D4ED8"
                strokeWidth="2"
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setFocusedAxis(a.id)}
                onClick={() => setFocusedAxis(a.id)}
              />
            );
          })}

          {/* Vertex axis labels */}
          <text
            x={cx}
            y={26}
            textAnchor="middle"
            className="fill-[#111318] text-[11px] font-medium"
          >
            Latência ({metrics.latencyScore}%)
          </text>
          <text
            x={334}
            y={cy + 4}
            textAnchor="end"
            className="fill-[#111318] text-[11px] font-medium"
          >
            GPU ({metrics.graphicsScore}%)
          </text>
          <text
            x={cx}
            y={278}
            textAnchor="middle"
            className="fill-[#111318] text-[11px] font-medium"
          >
            RAM / SSD ({metrics.memoryScore}%)
          </text>
          <text
            x={6}
            y={cy + 4}
            textAnchor="start"
            className="fill-[#111318] text-[11px] font-medium"
          >
            Priv. ({metrics.privacyScore}%)
          </text>
        </svg>
      </div>

      {/* Axis selector strip + clean detail line */}
      <div className="border-t border-[#EAEFF5] pt-4">
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Inspecionar eixo de calibração">
          {axes.map((axis) => {
            const isSelected = activeInfo.id === axis.id;
            return (
              <button
                key={axis.id}
                type="button"
                onClick={() => setFocusedAxis(axis.id)}
                className={`rounded-md px-2 py-1.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                  isSelected
                    ? 'bg-[#EEF2FF] text-[#1D4ED8]'
                    : 'bg-[#F8FAFC] text-[#525A6B] hover:text-[#111318]'
                }`}
              >
                <div className="text-[11px] font-medium truncate">{axis.shortLabel}</div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  {axis.value}%
                </div>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#525A6B]">
          <span className="font-semibold text-[#111318]">{activeInfo.label}:</span>{' '}
          {activeInfo.detail}
        </p>
      </div>
    </section>
  );
}
