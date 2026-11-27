interface AnimatedDriveCardProps {
  cleaning: boolean;
  progress: number;
  estimatedMb: number;
  totalFreedMb: number;
  selectedCount: number;
}

export function AnimatedDriveCard({
  cleaning,
  progress,
  estimatedMb,
  totalFreedMb,
  selectedCount,
}: AnimatedDriveCardProps) {
  return (
    <div className="sapekas-surface sapekas-device-grid relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Armazenamento & Cache
          </span>
          <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--text-primary)]">
            Unidade de Sistema (C:)
          </h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
          {cleaning ? `Varredura ${progress}%` : `${selectedCount} alvos`}
        </span>
      </div>

      {/* Monochrome Animated Hard Drive SVG */}
      <div className="relative my-5 flex items-center justify-center py-2">
        {cleaning && (
          <div
            aria-hidden="true"
            className="anim-scan-beam pointer-events-none absolute inset-x-4 top-0 h-0.5 bg-gradient-to-r from-transparent via-[var(--text-primary)] to-transparent"
          />
        )}

        <svg
          viewBox="0 0 280 212"
          className="h-52 w-full max-w-[300px]"
          role="img"
          aria-label={
            cleaning
              ? `Disco rígido em limpeza ativa (${progress}%)`
              : 'Ilustração vetorial do disco de armazenamento em espera'
          }
        >
          {/* Dashed telemetry connectors to floating tiles */}
          <path
            d="M 42 54 L 84 82"
            stroke="var(--svg-stroke-soft)"
            strokeWidth="1.2"
            fill="none"
            className="anim-dash"
          />
          <path
            d="M 238 56 L 194 84"
            stroke="var(--svg-stroke-soft)"
            strokeWidth="1.2"
            fill="none"
            className="anim-dash"
          />
          <path
            d="M 44 162 L 84 142"
            stroke="var(--svg-stroke-soft)"
            strokeWidth="1.2"
            fill="none"
            className="anim-dash"
          />
          <path
            d="M 236 164 L 194 142"
            stroke="var(--svg-stroke-soft)"
            strokeWidth="1.2"
            fill="none"
            className="anim-dash"
          />

          {/* Floating file/cache tiles */}
          <g className="anim-float-slow">
            <rect
              x="12"
              y="32"
              width="34"
              height="34"
              rx="10"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1.2"
            />
            <path
              d="M 23 44 H 35 M 23 50 H 32 M 23 56 H 35"
              stroke="var(--svg-stroke)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>

          <g className="anim-float-alt">
            <rect
              x="234"
              y="34"
              width="34"
              height="34"
              rx="10"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1.2"
            />
            <rect
              x="244"
              y="44"
              width="14"
              height="14"
              rx="3"
              fill="none"
              stroke="var(--svg-stroke)"
              strokeWidth="1.4"
            />
            <circle cx="251" cy="51" r="2.2" fill="var(--svg-stroke)" />
          </g>

          <g className="anim-float-alt">
            <rect
              x="12"
              y="146"
              width="34"
              height="34"
              rx="10"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1.2"
            />
            <path
              d="M 21 159 H 27 L 29 162 H 37 V 170 H 21 Z"
              fill="none"
              stroke="var(--svg-stroke)"
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
          </g>

          <g className="anim-float-slow">
            <rect
              x="234"
              y="148"
              width="34"
              height="34"
              rx="10"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1.2"
            />
            <path
              d="M 244 168 L 251 160 L 258 168 M 251 160 V 172"
              fill="none"
              stroke="var(--svg-stroke)"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Drive Chassis */}
          <rect
            x="74"
            y="24"
            width="132"
            height="164"
            rx="20"
            fill="var(--svg-fill-deep)"
            stroke="var(--svg-stroke)"
            strokeWidth="1.6"
          />
          {/* Corner screws */}
          <circle cx="88" cy="38" r="2.2" fill="var(--svg-stroke-soft)" />
          <circle cx="192" cy="38" r="2.2" fill="var(--svg-stroke-soft)" />
          <circle cx="88" cy="174" r="2.2" fill="var(--svg-stroke-soft)" />
          <circle cx="192" cy="174" r="2.2" fill="var(--svg-stroke-soft)" />

          {/* Spinning Platter */}
          <g className={cleaning ? 'anim-platter-active' : 'anim-platter-idle'}>
            <circle
              cx="140"
              cy="94"
              r="46"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke)"
              strokeWidth="1.5"
            />
            <circle
              cx="140"
              cy="94"
              r="34"
              fill="none"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1"
              strokeDasharray="16 8"
            />
            <circle
              cx="140"
              cy="94"
              r="22"
              fill="none"
              stroke="var(--svg-stroke-soft)"
              strokeWidth="1"
              strokeDasharray="10 6"
            />
            <path
              d="M 140 52 A 42 42 0 0 1 174 70"
              fill="none"
              stroke="var(--svg-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle
              cx="140"
              cy="94"
              r="11"
              fill="var(--svg-fill-deep)"
              stroke="var(--svg-stroke)"
              strokeWidth="1.5"
            />
            <circle cx="140" cy="94" r="3.5" fill="var(--svg-accent)" />
          </g>

          {/* Actuator Arm */}
          <g className={cleaning ? 'anim-arm-active' : 'anim-arm-idle'}>
            <path
              d="M 173 152 L 152 112 L 146 105"
              stroke="var(--svg-accent)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle
              cx="173"
              cy="152"
              r="9"
              fill="var(--svg-fill)"
              stroke="var(--svg-stroke)"
              strokeWidth="1.5"
            />
            <circle cx="173" cy="152" r="3" fill="var(--svg-accent)" />
          </g>

          {/* Status LED bar */}
          <rect
            x="96"
            y="168"
            width="38"
            height="4"
            rx="2"
            fill="var(--svg-stroke-soft)"
            opacity="0.45"
          />
          <rect
            x="96"
            y="168"
            width={cleaning ? 34 : 16}
            height="4"
            rx="2"
            fill="var(--svg-accent)"
          />
        </svg>
      </div>

      {/* Bottom Readout & Progress */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="text-xs text-[var(--text-muted)]">Estimativa selecionada</div>
            <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              ~{estimatedMb} <span className="text-sm font-normal text-[var(--text-muted)]">MB</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-[var(--text-muted)]">Liberado na sessão</div>
            <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[var(--status-ok)]">
              {totalFreedMb} MB
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
          <div
            className="h-full rounded-full bg-[var(--text-primary)] transition-all duration-200"
            style={{ width: `${cleaning ? progress : totalFreedMb > 0 ? 100 : 18}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export type InputDeviceTab = 'mouse' | 'keyboard' | 'monitor';

interface AnimatedInputDevicePreviewProps {
  device: InputDeviceTab;
  mouse1to1Active: boolean;
  dpi: number;
}

export function AnimatedInputDevicePreview({
  device,
  mouse1to1Active,
  dpi,
}: AnimatedInputDevicePreviewProps) {
  return (
    <div className="sapekas-surface sapekas-device-grid relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
          {device === 'mouse'
            ? 'Sensor & Resposta 1:1'
            : device === 'keyboard'
            ? 'FilterKeys & Taxa de Repetição'
            : 'Pipeline de Quadros'}
        </span>
        <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
          {device === 'mouse'
            ? `${dpi} DPI · ${mouse1to1Active ? '1:1 ON' : 'Padrão'}`
            : device === 'keyboard'
            ? 'Delay 0 · Speed 31'
            : 'MPO / HAGS'}
        </span>
      </div>

      <div className="my-5 flex items-center justify-center py-2">
        {device === 'mouse' && (
          <svg
            viewBox="0 0 240 200"
            className="h-48 w-full max-w-[260px]"
            role="img"
            aria-label="Ilustração animada de mouse gamer com resposta 1 para 1"
          >
            <g className="anim-float-slow">
              {/* Click ripple */}
              <circle
                cx="96"
                cy="68"
                r="14"
                fill="none"
                stroke="var(--svg-accent)"
                strokeWidth="1.5"
                className="anim-click-ripple"
              />
              {/* Cable */}
              <path
                d="M 120 26 C 120 12, 134 8, 146 10"
                fill="none"
                stroke="var(--svg-stroke-soft)"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* Mouse body */}
              <rect
                x="76"
                y="26"
                width="88"
                height="148"
                rx="44"
                fill="var(--svg-fill-deep)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.8"
              />
              {/* Left button click highlight */}
              <path
                d="M 119 28 C 94 28, 78 44, 78 72 V 86 H 119 Z"
                fill="var(--svg-accent)"
                className="anim-click-pulse"
              />
              {/* Button divider */}
              <path
                d="M 78 86 H 162 M 120 28 V 86"
                stroke="var(--svg-stroke-soft)"
                strokeWidth="1.3"
              />
              {/* Scroll wheel */}
              <rect
                x="114"
                y="46"
                width="12"
                height="26"
                rx="6"
                fill="var(--svg-fill)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.5"
              />
              <line
                x1="120"
                y1="52"
                x2="120"
                y2="66"
                stroke="var(--svg-accent)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              {/* Rear indicator */}
              <path
                d="M 108 136 Q 120 144 132 136"
                fill="none"
                stroke="var(--svg-stroke-soft)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </g>
          </svg>
        )}

        {device === 'keyboard' && (
          <svg
            viewBox="0 0 280 200"
            className="h-48 w-full max-w-[290px]"
            role="img"
            aria-label="Ilustração animada de teclado mecânico com teclas WASD"
          >
            <g className="anim-float-slow">
              <rect
                x="16"
                y="46"
                width="248"
                height="112"
                rx="18"
                fill="var(--svg-fill-deep)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.7"
              />
              {/* Top row keys */}
              {[30, 56, 82, 108, 134, 160, 186, 212, 238].map((x) => (
                <rect
                  key={x}
                  x={x}
                  y="60"
                  width="18"
                  height="16"
                  rx="4"
                  fill="var(--svg-fill)"
                  stroke="var(--svg-stroke-soft)"
                  strokeWidth="1.1"
                />
              ))}
              {/* WASD highlighted cluster */}
              <rect
                x="62"
                y="84"
                width="20"
                height="18"
                rx="4"
                fill="var(--svg-accent)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.2"
                className="anim-key-1"
              />
              <rect
                x="38"
                y="108"
                width="20"
                height="18"
                rx="4"
                fill="var(--svg-accent)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.2"
                className="anim-key-2"
              />
              <rect
                x="62"
                y="108"
                width="20"
                height="18"
                rx="4"
                fill="var(--svg-accent)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.2"
                className="anim-key-3"
              />
              <rect
                x="86"
                y="108"
                width="20"
                height="18"
                rx="4"
                fill="var(--svg-accent)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.2"
                className="anim-key-4"
              />

              {/* Remaining alpha keys */}
              {[114, 140, 166, 192, 218].map((x) => (
                <g key={x}>
                  <rect
                    x={x}
                    y="84"
                    width="20"
                    height="18"
                    rx="4"
                    fill="var(--svg-fill)"
                    stroke="var(--svg-stroke-soft)"
                    strokeWidth="1.1"
                  />
                  <rect
                    x={x}
                    y="108"
                    width="20"
                    height="18"
                    rx="4"
                    fill="var(--svg-fill)"
                    stroke="var(--svg-stroke-soft)"
                    strokeWidth="1.1"
                  />
                </g>
              ))}

              {/* Spacebar */}
              <rect
                x="78"
                y="133"
                width="124"
                height="14"
                rx="5"
                fill="var(--svg-fill)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.2"
              />
            </g>
          </svg>
        )}

        {device === 'monitor' && (
          <svg
            viewBox="0 0 280 200"
            className="h-48 w-full max-w-[290px]"
            role="img"
            aria-label="Ilustração animada de monitor exibindo linha de frametime"
          >
            <g className="anim-float-slow">
              {/* Monitor bezel */}
              <rect
                x="26"
                y="26"
                width="228"
                height="126"
                rx="14"
                fill="var(--svg-fill-deep)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.8"
              />
              {/* Inner screen */}
              <rect
                x="36"
                y="36"
                width="208"
                height="106"
                rx="8"
                fill="var(--svg-fill)"
                stroke="var(--svg-stroke-soft)"
                strokeWidth="1"
              />
              {/* Horizontal frametime guides */}
              <line x1="46" y1="68" x2="234" y2="68" stroke="var(--svg-stroke-soft)" strokeDasharray="4 4" strokeWidth="1" opacity="0.5" />
              <line x1="46" y1="108" x2="234" y2="108" stroke="var(--svg-stroke-soft)" strokeDasharray="4 4" strokeWidth="1" opacity="0.5" />
              {/* Live trace curve */}
              <path
                d="M 46 102 L 74 98 L 96 86 L 122 92 L 148 74 L 176 79 L 204 66 L 234 70"
                fill="none"
                stroke="var(--svg-accent)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="anim-dash"
              />
              {/* Stand neck & base */}
              <path
                d="M 128 152 L 124 176 H 156 L 152 152"
                fill="var(--svg-fill)"
                stroke="var(--svg-stroke)"
                strokeWidth="1.5"
              />
              <rect
                x="96"
                y="176"
                width="88"
                height="7"
                rx="3.5"
                fill="var(--svg-stroke)"
              />
            </g>
          </svg>
        )}
      </div>

      <p className="border-t border-[var(--border-subtle)] pt-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
        {device === 'mouse'
          ? 'Curva 1:1 desliga aceleração do ponteiro no registro do Windows. Polling Rate real é configurado no firmware do mouse.'
          : device === 'keyboard'
          ? 'Os tweaks de Teclado e FilterKeys na aba Otimização reduzem KeyboardDelay e ajustam resposta de repetição.'
          : 'Para menor latência de quadros, combine HAGS + MMCSS Games na aba Otimização mantendo o DWM intacto.'}
      </p>
    </div>
  );
}
