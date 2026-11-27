import type { CrosshairConfig } from '../../utils/crosshair';

interface CrosshairSvgProps {
  config: CrosshairConfig;
  canvasSize?: number;
  scale?: number;
  className?: string;
}

export function CrosshairSvg({
  config,
  canvasSize = 120,
  scale = 1,
  className,
}: CrosshairSvgProps) {
  const cx = canvasSize / 2;
  const cy = canvasSize / 2;
  const size = config.size * scale;
  const t = Math.max(1, config.thickness * scale);
  const gap = config.gap * scale;
  const ow = config.outline ? config.outlineWidth * scale : 0;
  const outlineStroke = '#08060e';
  const opacity = config.opacity / 100;

  const showDot =
    config.style === 'dot' ||
    config.style === 'cross-dot' ||
    config.style === 'circle-dot' ||
    config.centerDot;

  const dotRadius =
    (config.style === 'dot'
      ? Math.max(config.dotSize, config.thickness + 1.5)
      : config.dotSize) *
    0.5 *
    scale;

  const renderRectBar = (key: string, x: number, y: number, w: number, h: number) => (
    <g key={key}>
      {ow > 0 && (
        <rect
          x={x - ow}
          y={y - ow}
          width={w + ow * 2}
          height={h + ow * 2}
          rx={0.5}
          fill={outlineStroke}
          fillOpacity={0.9}
        />
      )}
      <rect x={x} y={y} width={w} height={h} fill={config.color} />
    </g>
  );

  return (
    <svg
      width={canvasSize}
      height={canvasSize}
      viewBox={`0 0 ${canvasSize} ${canvasSize}`}
      aria-hidden="true"
      style={{ opacity }}
      className={className}
    >
      {(config.style === 'cross' || config.style === 'cross-dot') && (
        <>
          {renderRectBar('top', cx - t / 2, cy - gap - size, t, size)}
          {renderRectBar('bottom', cx - t / 2, cy + gap, t, size)}
          {renderRectBar('left', cx - gap - size, cy - t / 2, size, t)}
          {renderRectBar('right', cx + gap, cy - t / 2, size, t)}
        </>
      )}

      {config.style === 'x' && (() => {
        const d1 = gap * 0.72;
        const d2 = (gap + size) * 0.72;
        const segs = [
          [cx - d2, cy - d2, cx - d1, cy - d1],
          [cx + d1, cy - d1, cx + d2, cy - d2],
          [cx - d2, cy + d2, cx - d1, cy + d1],
          [cx + d1, cy + d1, cx + d2, cy + d2],
        ];
        return (
          <g strokeLinecap="square">
            {ow > 0 &&
              segs.map(([x1, y1, x2, y2], idx) => (
                <line
                  key={`xo-${idx}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={outlineStroke}
                  strokeOpacity={0.9}
                  strokeWidth={t + ow * 2}
                />
              ))}
            {segs.map(([x1, y1, x2, y2], idx) => (
              <line
                key={`x-${idx}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={config.color}
                strokeWidth={t}
              />
            ))}
          </g>
        );
      })()}

      {config.style === 'circle-dot' && (() => {
        const radius = Math.max(4 * scale, size);
        return (
          <g fill="none">
            {ow > 0 && (
              <circle
                cx={cx}
                cy={cy}
                r={radius}
                stroke={outlineStroke}
                strokeOpacity={0.9}
                strokeWidth={t + ow * 2}
              />
            )}
            <circle cx={cx} cy={cy} r={radius} stroke={config.color} strokeWidth={t} />
          </g>
        );
      })()}

      {config.style === 'brackets' && (() => {
        const span = gap + size;
        const arm = Math.max(4 * scale, size * 0.58);
        return (
          <>
            {renderRectBar('tl-h', cx - span, cy - span, arm, t)}
            {renderRectBar('tl-v', cx - span, cy - span, t, arm)}
            {renderRectBar('tr-h', cx + span - arm, cy - span, arm, t)}
            {renderRectBar('tr-v', cx + span - t, cy - span, t, arm)}
            {renderRectBar('bl-h', cx - span, cy + span - t, arm, t)}
            {renderRectBar('bl-v', cx - span, cy + span - arm, t, arm)}
            {renderRectBar('br-h', cx + span - arm, cy + span - t, arm, t)}
            {renderRectBar('br-v', cx + span - t, cy + span - arm, t, arm)}
          </>
        );
      })()}

      {showDot && (
        <g>
          {ow > 0 && (
            <circle
              cx={cx}
              cy={cy}
              r={dotRadius + ow}
              fill={outlineStroke}
              fillOpacity={0.9}
            />
          )}
          <circle cx={cx} cy={cy} r={dotRadius} fill={config.color} />
        </g>
      )}
    </svg>
  );
}

interface LiveCrosshairOverlayProps {
  enabled: boolean;
  config: CrosshairConfig;
}

export function LiveCrosshairOverlay({ enabled, config }: LiveCrosshairOverlayProps) {
  if (!enabled) return null;

  return (
    <div
      data-testid="live-crosshair-overlay"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center"
    >
      <div
        style={{
          transform: `translate(${config.offsetX}px, ${config.offsetY}px)`,
        }}
      >
        <CrosshairSvg config={config} canvasSize={140} />
      </div>
    </div>
  );
}
