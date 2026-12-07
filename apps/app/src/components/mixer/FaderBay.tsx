import { useEffect, useRef } from "react";
import { FADER_CAP_PX, FADER_INSET_PX, Fader } from "@/components/mixer/Fader";
import type { StereoMeterTap } from "@/engine/strackEngine";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { MIN_DB, SCALE_MARKS, dbToPos, formatDb, gainToDb, posToDb } from "@/lib/mixerTaper";
import { hexToRgba } from "@/lib/theme";

const SEGMENT_PITCH = 3; // 2px LED brick + 1px gap
const RELEASE_DB_PER_S = 26;
const HOLD_MS = 1400;
const HOLD_FALL_DB_PER_S = 18;

type Zone = "safe" | "hot" | "over";

function zoneForDb(db: number): Zone {
  if (db > 0) return "over";
  if (db > -6) return "hot";
  return "safe";
}

/** Vertical position along the shared fader travel, as a CSS length from the bay bottom. */
function travelBottom(pos: number): string {
  return `calc(${FADER_INSET_PX}px + (100% - ${FADER_CAP_PX}px) * ${pos})`;
}

function DbScale() {
  return (
    <div className="relative h-full w-5 shrink-0 font-mono text-[8px] text-muted/80 tabular-nums select-none">
      {SCALE_MARKS.map((db) => (
        <span
          key={db}
          className={cn(
            "absolute right-0 flex translate-y-1/2 items-center gap-[2px] leading-none",
            db === 0 && "text-bone/90",
          )}
          style={{ bottom: travelBottom(dbToPos(db)) }}
        >
          {db > 0 ? `+${db}` : db}
          <span className={cn("h-px w-[3px]", db === 0 ? "bg-bone/70" : "bg-muted/50")} />
        </span>
      ))}
      <span
        className="absolute right-0 flex translate-y-1/2 items-center gap-[2px] leading-none"
        style={{ bottom: travelBottom(0) }}
      >
        -∞
        <span className="h-px w-[3px] bg-muted/50" />
      </span>
    </div>
  );
}

interface FaderBayProps {
  gain: number;
  onGainChange: (gain: number) => void;
  /** Accent color for the fader cap. */
  color: string;
  ariaLabel: string;
  /** Returns this strip's post-fader stereo analyser tap. */
  getMeter: () => StereoMeterTap | null;
  /** Whether the transport is running (meter loop only runs while playing). */
  active: boolean;
  dimmed?: boolean;
  /** Master bus: wider meter bars. */
  wide?: boolean;
  /** Fader is driven by a MIXER code pattern. */
  automated?: boolean;
  className?: string;
}

/**
 * Console channel bay: dB scale │ vertical fader │ stereo L/R LED peak meter,
 * plus fader-value and max-peak (click to reset, latches CLIP) readouts.
 */
export function FaderBay({
  gain,
  onGainChange,
  color,
  ariaLabel,
  getMeter,
  active,
  dimmed = false,
  wide = false,
  automated = false,
  className,
}: FaderBayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakTextRef = useRef<HTMLSpanElement | null>(null);
  const peakBoxRef = useRef<HTMLButtonElement | null>(null);
  const maxPeakRef = useRef(Number.NEGATIVE_INFINITY);
  const getMeterRef = useRef(getMeter);
  getMeterRef.current = getMeter;
  const { activeTheme } = useTheme();
  const { ledGreen, ledAmber, ledRed, bone } = activeTheme.tokens;

  const renderPeakReadout = () => {
    const maxPeak = maxPeakRef.current;
    if (peakTextRef.current) {
      peakTextRef.current.textContent = formatDb(maxPeak);
    }
    peakBoxRef.current?.toggleAttribute("data-clip", maxPeak >= -0.01);
  };

  const resetPeak = () => {
    maxPeakRef.current = Number.NEGATIVE_INFINITY;
    renderPeakReadout();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const zoneLit: Record<Zone, string> = { safe: ledGreen, hot: ledAmber, over: ledRed };
    const zoneUnlit: Record<Zone, string> = {
      safe: hexToRgba(ledGreen, 0.12),
      hot: hexToRgba(ledAmber, 0.14),
      over: hexToRgba(ledRed, 0.16),
    };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let segmentZones: Zone[] = [];
    let segmentPos: number[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      const count = Math.max(1, Math.floor(height / SEGMENT_PITCH));
      segmentZones = [];
      segmentPos = [];
      for (let i = 0; i < count; i++) {
        // Segment top edge decides when it lights, centre decides its colour zone
        segmentPos.push((i + 1) / count);
        segmentZones.push(zoneForDb(posToDb((i + 0.5) / count)));
      }
    };

    const levels = [MIN_DB, MIN_DB];
    const holds = [MIN_DB, MIN_DB];
    const holdTimes = [0, 0];

    const draw = (lit: boolean) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const gap = 2;
      const barW = (width - gap) / 2;

      for (let ch = 0; ch < 2; ch++) {
        const x = ch * (barW + gap);
        const levelPos = lit ? dbToPos(levels[ch] ?? MIN_DB) : 0;
        for (let i = 0; i < segmentPos.length; i++) {
          const zone = segmentZones[i] ?? "safe";
          const segTop = segmentPos[i] ?? 1;
          ctx.fillStyle =
            segTop - 1 / segmentPos.length < levelPos ? zoneLit[zone] : zoneUnlit[zone];
          ctx.fillRect(x, height - (i + 1) * SEGMENT_PITCH + 1, barW, SEGMENT_PITCH - 1);
        }

        const holdDb = holds[ch] ?? MIN_DB;
        if (lit && holdDb > MIN_DB + 1) {
          const holdPos = dbToPos(holdDb);
          const y = Math.max(0, height - holdPos * height);
          ctx.fillStyle = holdDb > 0 ? zoneLit.over : bone;
          ctx.fillRect(x, Math.min(height - 2, y), barW, 2);
        }
      }
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (!active) draw(false);
    });
    ro.observe(canvas);

    if (!active) {
      draw(false);
      return () => ro.disconnect();
    }

    let buffer: Float32Array<ArrayBuffer> | null = null;
    let last = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const taps = getMeterRef.current();

      for (let ch = 0; ch < 2; ch++) {
        const analyser = taps ? (ch === 0 ? taps.left : taps.right) : null;
        let peak = 0;
        if (analyser) {
          if (!buffer || buffer.length !== analyser.fftSize) {
            buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
          }
          analyser.getFloatTimeDomainData(buffer);
          for (let i = 0; i < buffer.length; i++) {
            const abs = Math.abs(buffer[i] ?? 0);
            if (abs > peak) peak = abs;
          }
        }
        const db = gainToDb(peak);

        // Ballistics: instant attack, smooth release
        const prevLevel = levels[ch] ?? MIN_DB;
        levels[ch] = db >= prevLevel ? db : Math.max(db, prevLevel - RELEASE_DB_PER_S * dt, MIN_DB);

        // Peak hold cap: hold, then fall
        const prevHold = holds[ch] ?? MIN_DB;
        if (db >= prevHold) {
          holds[ch] = db;
          holdTimes[ch] = now;
        } else if (now - (holdTimes[ch] ?? 0) > HOLD_MS) {
          holds[ch] = Math.max(db, prevHold - HOLD_FALL_DB_PER_S * dt, MIN_DB);
        }

        if (db > maxPeakRef.current + 0.05) {
          maxPeakRef.current = db;
          renderPeakReadout();
        }
      }

      draw(true);
      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
    // renderPeakReadout only touches refs
  }, [active, ledGreen, ledAmber, ledRed, bone]);

  const meterWidth = wide ? 24 : 16;

  return (
    <div className={cn("flex flex-col items-stretch gap-1.5", className)}>
      <div className="flex h-[148px] items-stretch justify-center gap-1">
        <DbScale />
        <Fader
          gain={gain}
          onChange={onGainChange}
          color={color}
          ariaLabel={ariaLabel}
          dimmed={dimmed}
          automated={automated}
        />
        <div className="relative shrink-0" style={{ width: meterWidth + 4 }}>
          <div
            className="absolute inset-x-0 overflow-hidden rounded-xs border border-hairline bg-well p-px"
            style={{ top: FADER_INSET_PX - 2, bottom: FADER_INSET_PX - 2 }}
          >
            <canvas ref={canvasRef} className="block h-full w-full" />
          </div>
          <div className="absolute inset-x-0 bottom-0 flex justify-around font-mono text-[7px] leading-none text-muted/70">
            <span>L</span>
            <span>R</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 font-mono text-[9px] tabular-nums">
        <span
          className={cn(
            "truncate rounded-xs border bg-well px-1 py-0.5 text-center shadow-[inset_0_1px_2px_var(--color-bevel-lo)]",
            automated ? "border-led-amber/50 text-led-amber" : "border-hairline text-led-cyan",
          )}
          title={
            automated
              ? "Fader level, automated by MIXER code. Grab the fader to take over until the code is applied again."
              : "Fader level"
          }
        >
          {automated ? "A " : ""}
          {formatDb(gainToDb(gain))}
        </span>
        <button
          ref={peakBoxRef}
          type="button"
          onClick={resetPeak}
          className="group/peak cursor-pointer truncate rounded-xs border border-hairline bg-well px-1 py-0.5 text-center text-muted shadow-[inset_0_1px_2px_var(--color-bevel-lo)] transition-colors hover:border-muted/50 data-clip:border-led-red/70 data-clip:bg-led-red/15 data-clip:text-led-red"
          title="Max peak since reset (dBFS). Turns red on clip — click to reset."
        >
          <span ref={peakTextRef}>-∞</span>
        </button>
      </div>
    </div>
  );
}
