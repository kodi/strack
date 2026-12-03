import { useRef } from "react";
import { cn } from "@/lib/cn";
import { clamp01, formatDb, gainToDb, gainToPos, posToGain } from "@/lib/mixerTaper";

/** Fader cap height in px. Scale + meter use half of it as top/bottom inset so all three align. */
export const FADER_CAP_PX = 24;
export const FADER_INSET_PX = FADER_CAP_PX / 2;

interface FaderProps {
  /** Linear gain (0..2). */
  gain: number;
  onChange: (gain: number) => void;
  /** Accent color for the cap's center line. */
  color: string;
  ariaLabel: string;
  /** Dims the cap when the channel is muted / not audible. */
  dimmed?: boolean;
  /** Driven by a MIXER code pattern: amber outline on the cap. */
  automated?: boolean;
  className?: string;
}

/**
 * Vertical console fader.
 * - Click the track to jump, drag anywhere (relative movement, no cap jump when grabbing it)
 * - Shift + drag for fine control
 * - Double-click resets to unity (0 dB)
 * - Arrow keys ±small step, PageUp/PageDown ±large step, Home = 0 dB, End = -∞
 */
export function Fader({
  gain,
  onChange,
  color,
  ariaLabel,
  dimmed = false,
  automated = false,
  className,
}: FaderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ lastY: number; pos: number; pointerId: number } | null>(null);
  const pos = gainToPos(gain);
  const db = gainToDb(gain);

  const travelPx = () => {
    const rect = trackRef.current?.getBoundingClientRect();
    return Math.max(1, (rect?.height ?? FADER_CAP_PX + 1) - FADER_CAP_PX);
  };

  const commit = (nextPos: number) => {
    onChange(posToGain(clamp01(nextPos)));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !trackRef.current) return;
    e.preventDefault();
    trackRef.current.focus({ preventScroll: true });

    let startPos = pos;
    const grabbedCap = (e.target as HTMLElement).closest("[data-fader-cap]");
    if (!grabbedCap) {
      const rect = trackRef.current.getBoundingClientRect();
      startPos = clamp01(1 - (e.clientY - rect.top - FADER_INSET_PX) / travelPx());
      commit(startPos);
    }

    trackRef.current.setPointerCapture(e.pointerId);
    dragRef.current = { lastY: e.clientY, pos: startPos, pointerId: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dy = e.clientY - drag.lastY;
    if (dy === 0) return;
    const sensitivity = e.shiftKey ? 0.2 : 1;
    drag.pos = clamp01(drag.pos - (dy / travelPx()) * sensitivity);
    drag.lastY = e.clientY;
    commit(drag.pos);
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Leave Alt / Cmd / Ctrl combos to the global performance shortcuts
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const small = e.shiftKey ? 0.002 : 0.01;
    let next: number | null = null;
    switch (e.key) {
      case "ArrowUp":
      case "ArrowRight":
        next = pos + small;
        break;
      case "ArrowDown":
      case "ArrowLeft":
        next = pos - small;
        break;
      case "PageUp":
        next = pos + 0.05;
        break;
      case "PageDown":
        next = pos - 0.05;
        break;
      case "Home":
        e.preventDefault();
        onChange(1);
        return;
      case "End":
        next = 0;
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
    commit(next);
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={1}
      aria-valuenow={Number(pos.toFixed(3))}
      aria-valuetext={`${formatDb(db)} dB`}
      title={`${ariaLabel}: ${formatDb(db)} dB — drag (Shift = fine), double-click = 0 dB`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => onChange(1)}
      onKeyDown={onKeyDown}
      className={cn(
        "group/fader relative h-full w-8 shrink-0 cursor-ns-resize touch-none rounded-xs select-none focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-led-cyan",
        className,
      )}
    >
      {/* Recessed fader slot */}
      <div
        className="absolute left-1/2 w-[5px] -translate-x-1/2 rounded-full border border-black/80 bg-[#050608] shadow-[inset_0_1px_3px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.04)]"
        style={{ top: FADER_INSET_PX - 2, bottom: FADER_INSET_PX - 2 }}
      />

      {/* Unity (0 dB) detent tick */}
      <div
        className="pointer-events-none absolute inset-x-1 h-px bg-muted/35"
        style={{ bottom: `calc(${FADER_INSET_PX}px + (100% - ${FADER_CAP_PX}px) * 0.8)` }}
      />

      {/* Fader cap */}
      <div
        data-fader-cap
        className={cn(
          "absolute inset-x-0 flex cursor-grab flex-col justify-center rounded-[3px] border border-black/90 shadow-[0_3px_5px_rgba(0,0,0,0.75)] transition-[filter] group-active/fader:cursor-grabbing",
          "bg-[linear-gradient(to_bottom,#4a5162_0%,#2e3340_42%,#1c2029_50%,#2a2f3b_58%,#3d4453_100%)]",
          dimmed && "brightness-60",
          automated && "outline outline-1 outline-led-amber/80",
        )}
        style={{
          height: FADER_CAP_PX,
          top: `calc((100% - ${FADER_CAP_PX}px) * ${1 - pos})`,
        }}
      >
        <div className="mx-[3px] h-px bg-white/10" />
        <div
          className="mx-[3px] my-[3px] h-[2px] rounded-full"
          style={{
            backgroundColor: color,
            boxShadow: dimmed ? undefined : `0 0 6px ${color}aa`,
            opacity: dimmed ? 0.4 : 1,
          }}
        />
        <div className="mx-[3px] h-px bg-black/40" />
      </div>
    </div>
  );
}
