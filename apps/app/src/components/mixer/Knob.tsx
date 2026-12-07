import { useId, useRef } from "react";
import { cn } from "@/lib/cn";
import { clamp01 } from "@/lib/mixerTaper";

const SWEEP_DEG = 135; // ±135° → 270° total travel

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
}

function arcPath(cx: number, cy: number, r: number, fromDeg: number, toDeg: number): string {
  const [x0, y0] = polar(cx, cy, r, fromDeg);
  const [x1, y1] = polar(cx, cy, r, toDeg);
  const large = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
  const sweep = toDeg > fromDeg ? 1 : 0;
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} ${sweep} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

interface KnobProps {
  /** Normalized value 0..1. */
  value: number;
  onChange: (value: number) => void;
  /** Value restored on double-click. */
  defaultValue: number;
  /** Bipolar knobs (e.g. pan) draw their value arc from 12 o'clock. */
  bipolar?: boolean;
  color: string;
  label: string;
  /** Short readout under the knob, e.g. "C", "L40", "2.4k". */
  display: string;
  ariaLabel: string;
  title?: string;
  /** Driven by a MIXER code pattern: shows an AUTO marker; grabbing the knob takes over. */
  automated?: boolean;
  className?: string;
}

/**
 * Rotary hardware knob: drag up/down (Shift = fine), double-click to reset,
 * arrow keys to nudge. Pointer is captured so dragging never selects text.
 */
export function Knob({
  value,
  onChange,
  defaultValue,
  bipolar = false,
  color,
  label,
  display,
  ariaLabel,
  title,
  automated = false,
  className,
}: KnobProps) {
  const dragRef = useRef<{ lastY: number; value: number; pointerId: number } | null>(null);
  const gradientId = `knob-body-${useId().replace(/:/g, "")}`;
  const v = clamp01(value);
  const angle = -SWEEP_DEG + v * SWEEP_DEG * 2;
  const startAngle = bipolar ? 0 : -SWEEP_DEG;
  const size = 30;
  const c = size / 2;
  const r = 12;
  const showValueArc = Math.abs(angle - startAngle) > 0.5;
  const [px, py] = polar(c, c, 7.5, angle);
  const [ix, iy] = polar(c, c, 2.5, angle);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { lastY: e.clientY, value: v, pointerId: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dy = e.clientY - drag.lastY;
    if (dy === 0) return;
    drag.lastY = e.clientY;
    drag.value = clamp01(drag.value - dy / (e.shiftKey ? 600 : 140));
    onChange(drag.value);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.shiftKey ? 0.005 : 0.02;
    let next: number | null = null;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") next = v + step;
    if (e.key === "ArrowDown" || e.key === "ArrowLeft") next = v - step;
    if (e.key === "Home") next = defaultValue;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(clamp01(next));
  };

  return (
    <div className={cn("flex flex-col items-center gap-0.5", className)}>
      <span
        className={cn(
          "font-mono text-[8px] font-semibold tracking-widest uppercase",
          automated ? "text-led-amber" : "text-muted",
        )}
      >
        {automated ? `${label}·A` : label}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={Number(v.toFixed(3))}
        aria-valuetext={display}
        title={
          title ??
          (automated
            ? `${ariaLabel}: ${display} — automated by MIXER code. Grab to take over until the code is applied again.`
            : `${ariaLabel}: ${display} — drag up/down (Shift = fine), double-click to reset`)
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => onChange(defaultValue)}
        onKeyDown={onKeyDown}
        className="cursor-ns-resize touch-none rounded-full select-none focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-led-cyan"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {/* Outer travel track */}
          <path
            d={arcPath(c, c, r, -SWEEP_DEG, SWEEP_DEG)}
            fill="none"
            stroke="var(--color-knob-track)"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
          {/* Lit value arc */}
          {showValueArc && (
            <path
              d={arcPath(c, c, r, Math.min(startAngle, angle), Math.max(startAngle, angle))}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinecap="round"
              style={{ filter: `drop-shadow(0 0 2px ${color})` }}
            />
          )}
          {/* Knob body */}
          <circle
            cx={c}
            cy={c}
            r={9}
            fill={`url(#${gradientId})`}
            stroke="var(--color-knob-rim)"
            strokeWidth={1}
          />
          <circle
            cx={c}
            cy={c}
            r={8}
            fill="none"
            stroke="var(--color-bevel-hi)"
            strokeWidth={0.75}
          />
          {/* Pointer */}
          <line
            x1={ix}
            y1={iy}
            x2={px}
            y2={py}
            stroke="var(--color-bone)"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <defs>
            <radialGradient id={gradientId} cx="40%" cy="30%" r="75%">
              <stop offset="0%" stopColor="var(--color-knob-hi)" />
              <stop offset="60%" stopColor="var(--color-knob-mid)" />
              <stop offset="100%" stopColor="var(--color-knob-lo)" />
            </radialGradient>
          </defs>
        </svg>
      </div>
      <span className="font-mono text-[9px] text-bone/90 tabular-nums">{display}</span>
    </div>
  );
}
