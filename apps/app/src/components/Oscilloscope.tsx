import { useEffect, useRef } from "react";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { hexToRgba } from "@/lib/theme";

export type OscilloscopeMode = "scope" | "bars";

interface OscilloscopeProps {
  /** Returns the live WebAudio AnalyserNode to sample, or null if not ready. */
  getAnalyser: () => AnalyserNode | null;
  /** Whether playback is currently active. */
  active: boolean;
  /** Whether the channel is muted/non-audible (dims trace to idle line). */
  muted?: boolean;
  /** Display mode: waveform oscilloscope or FT2 segmented spectrum bars. */
  mode?: OscilloscopeMode;
  /** Trace hex color. */
  color: string;
  /** Optional tiny corner label inside the display bezel (e.g. "MASTER" or "CH 01"). */
  label?: string;
  /** Optional right-side status badge when muted or soloed. */
  badge?: string;
  /** Optional click handler (e.g. toggle scope/bars mode). */
  onClick?: () => void;
  title?: string;
  className?: string;
}

/**
 * Finds a rising zero-crossing point in the first half of the buffer
 * to stabilize periodic waveforms like an authentic FT2 / hardware scope.
 */
function findTriggerIndex(samples: Float32Array<ArrayBufferLike>): number {
  const half = Math.floor(samples.length / 2);
  for (let i = 1; i < half; i++) {
    const prev = samples[i - 1] ?? 0;
    const curr = samples[i] ?? 0;
    if (prev <= 0 && curr > 0.004) {
      return i;
    }
  }
  return 0;
}

export function Oscilloscope({
  getAnalyser,
  active,
  muted = false,
  mode = "scope",
  color,
  label,
  badge,
  onClick,
  title,
  className,
}: OscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getAnalyserRef = useRef(getAnalyser);
  getAnalyserRef.current = getAnalyser;
  const { activeTheme } = useTheme();
  const { well, muted: mutedHex, ledGreen, ledAmber, ledRed, bone } = activeTheme.tokens;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const gridColor = hexToRgba(mutedHex, 0.14);
    const barIdleColor = hexToRgba(ledGreen, 0.16);

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawScopeGrid = (c: CanvasRenderingContext2D, w: number, h: number) => {
      const midY = Math.round(h / 2) + 0.5;
      c.save();
      c.strokeStyle = gridColor;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, midY);
      c.lineTo(w, midY);
      const cols = 4;
      for (let i = 1; i < cols; i++) {
        const x = Math.round((w / cols) * i) + 0.5;
        c.moveTo(x, 0);
        c.lineTo(x, h);
      }
      c.stroke();
      c.restore();
    };

    const drawIdle = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = well;
      ctx.fillRect(0, 0, width, height);

      if (mode === "bars") {
        const barCount = Math.max(12, Math.min(80, Math.floor(width / 8)));
        const gap = 2;
        const barW = Math.max(2, (width - gap * (barCount + 1)) / barCount);
        ctx.fillStyle = barIdleColor;
        for (let i = 0; i < barCount; i++) {
          const x = gap + i * (barW + gap);
          ctx.fillRect(x, height - 3, barW, 2);
        }
        return;
      }

      drawScopeGrid(ctx, width, height);
      const midY = Math.round(height / 2) + 0.5;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = muted ? 0.18 : 0.35;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();
      ctx.restore();
    };

    if (!active) {
      drawIdle();
      return () => {
        ro.disconnect();
      };
    }

    let rafId = 0;
    let timeBuffer: Float32Array<ArrayBuffer> | null = null;
    let freqBuffer: Uint8Array<ArrayBuffer> | null = null;
    let peakCaps: Float32Array = new Float32Array(0);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = well;
    ctx.fillRect(0, 0, width, height);

    const renderBars = (analyser: AnalyserNode | null) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = well;
      ctx.fillRect(0, 0, width, height);

      const barCount = Math.max(12, Math.min(80, Math.floor(width / 8)));
      const gap = 2;
      const barW = Math.max(2, (width - gap * (barCount + 1)) / barCount);

      if (peakCaps.length !== barCount) {
        peakCaps = new Float32Array(barCount);
      }

      if (!analyser || muted) {
        ctx.fillStyle = barIdleColor;
        for (let i = 0; i < barCount; i++) {
          const x = gap + i * (barW + gap);
          ctx.fillRect(x, height - 3, barW, 2);
        }
        return;
      }

      if (!freqBuffer || freqBuffer.length !== analyser.frequencyBinCount) {
        freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      }
      analyser.getByteFrequencyData(freqBuffer);

      const maxBin = Math.min(freqBuffer.length - 1, Math.floor(freqBuffer.length * 0.72));
      const minBin = 1;
      const usableHeight = Math.max(4, height - 4);
      const segStep = 3; // 2px LED brick + 1px gap

      for (let i = 0; i < barCount; i++) {
        // Logarithmic bin range so bass/mids/highs distribute musically
        const t0 = i / barCount;
        const t1 = (i + 1) / barCount;
        const b0 = Math.floor(minBin * Math.pow(maxBin / minBin, t0));
        const b1 = Math.max(b0 + 1, Math.floor(minBin * Math.pow(maxBin / minBin, t1)));

        let maxVal = 0;
        for (let b = b0; b <= Math.min(b1, maxBin); b++) {
          const v = freqBuffer[b] ?? 0;
          if (v > maxVal) maxVal = v;
        }

        const norm = Math.pow(maxVal / 255, 1.15);
        const barH = Math.round(norm * usableHeight);

        const prevPeak = peakCaps[i] ?? 0;
        const nextPeak = barH >= prevPeak ? barH : Math.max(0, prevPeak - 0.65);
        peakCaps[i] = nextPeak;

        const x = gap + i * (barW + gap);

        // Draw segmented LED bricks bottom-up (green -> amber -> red)
        for (let yOff = 0; yOff < barH; yOff += segStep) {
          const ratio = yOff / usableHeight;
          ctx.fillStyle = ratio > 0.8 ? ledRed : ratio > 0.56 ? ledAmber : color;
          ctx.fillRect(x, height - 2 - yOff - 2, barW, 2);
        }

        // Falling peak-hold LED cap
        if (nextPeak > 2) {
          const peakRatio = nextPeak / usableHeight;
          ctx.fillStyle = peakRatio > 0.8 ? ledRed : bone;
          ctx.fillRect(x, Math.max(1, height - 2 - Math.round(nextPeak) - 2), barW, 1.5);
        } else {
          ctx.fillStyle = barIdleColor;
          ctx.fillRect(x, height - 3, barW, 2);
        }
      }
    };

    const renderScope = (analyser: AnalyserNode | null) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = well;
      ctx.fillRect(0, 0, width, height);
      drawScopeGrid(ctx, width, height);

      const midY = height / 2;

      if (!analyser || muted) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = muted ? 0.16 : 0.35;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(midY) + 0.5);
        ctx.lineTo(width, Math.round(midY) + 0.5);
        ctx.stroke();
        ctx.restore();
        return;
      }

      if (!timeBuffer || timeBuffer.length !== analyser.fftSize) {
        timeBuffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      }
      analyser.getFloatTimeDomainData(timeBuffer);

      let peak = 0;
      for (let i = 0; i < timeBuffer.length; i++) {
        const abs = Math.abs(timeBuffer[i] ?? 0);
        if (abs > peak) peak = abs;
      }

      const startIdx = peak > 0.005 ? findTriggerIndex(timeBuffer) : 0;
      const sampleCount = Math.floor(timeBuffer.length / 2);
      const ampScale =
        height * 0.44 * (peak > 0.005 ? Math.min(1.6, 0.9 / Math.max(peak, 0.25)) : 1);

      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = color;
      ctx.lineWidth = peak > 0.005 ? 1.5 : 1;
      ctx.globalAlpha = peak > 0.005 ? 0.95 : 0.35;

      ctx.beginPath();
      for (let i = 0; i < sampleCount; i++) {
        const sample = timeBuffer[startIdx + i] ?? 0;
        const x = (i / (sampleCount - 1)) * width;
        const y = Math.max(2, Math.min(height - 2, midY - sample * ampScale));
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    const render = () => {
      const analyser = getAnalyserRef.current();
      if (mode === "bars") {
        renderBars(analyser);
      } else {
        renderScope(analyser);
      }
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [active, muted, mode, color, well, mutedHex, ledGreen, ledAmber, ledRed, bone]);

  const interactive = Boolean(onClick);

  return (
    <div
      role={interactive ? "button" : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      title={title}
      className={cn(
        "relative overflow-hidden rounded-xs border border-hairline bg-well",
        interactive &&
          "cursor-pointer transition-colors hover:border-led-green/60 focus-visible:border-led-cyan focus-visible:outline-none",
        className,
      )}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {label && (
        <span className="pointer-events-none absolute top-0.5 left-1.5 font-mono text-[8px] font-semibold tracking-widest text-muted/75 uppercase">
          {label}
        </span>
      )}
      {badge && (
        <span className="pointer-events-none absolute top-0.5 right-1.5 font-mono text-[8px] font-bold tracking-wider text-led-red/90 uppercase">
          {badge}
        </span>
      )}
    </div>
  );
}
