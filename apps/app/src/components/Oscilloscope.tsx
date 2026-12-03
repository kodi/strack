import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";

interface OscilloscopeProps {
  /** Returns the live WebAudio AnalyserNode to sample, or null if not ready. */
  getAnalyser: () => AnalyserNode | null;
  /** Whether playback is currently active. */
  active: boolean;
  /** Whether the channel is muted/non-audible (dims trace to idle line). */
  muted?: boolean;
  /** Phosphor trace hex color. */
  color: string;
  /** Optional tiny corner label inside the CRT bezel (e.g. "MASTER" or "CH 01"). */
  label?: string;
  /** Optional right-side status badge when muted or soloed. */
  badge?: string;
  className?: string;
}

/**
 * Finds a rising zero-crossing point in the first half of the buffer
 * to stabilize periodic waveforms like an authentic FT2 / hardware scope.
 */
function findTriggerIndex(samples: Float32Array<ArrayBufferLike>): number {
  const half = Math.floor(samples.length / 2);
  // Require a small slope threshold so noise doesn't cause false triggers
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
  color,
  label,
  badge,
  className,
}: OscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const getAnalyserRef = useRef(getAnalyser);
  getAnalyserRef.current = getAnalyser;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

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

    const drawGrid = (c: CanvasRenderingContext2D, w: number, h: number) => {
      const midY = Math.round(h / 2) + 0.5;
      c.save();
      // Subtle CRT graticule lines
      c.strokeStyle = "rgba(138, 146, 162, 0.1)";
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
      ctx.fillStyle = "#06080b";
      ctx.fillRect(0, 0, width, height);
      drawGrid(ctx, width, height);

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
    let buffer: Float32Array<ArrayBuffer> | null = null;

    // Initial crisp clear
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#06080b";
    ctx.fillRect(0, 0, width, height);

    const render = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Subtle CRT phosphor persistence decay
      ctx.fillStyle = "rgba(6, 8, 11, 0.52)";
      ctx.fillRect(0, 0, width, height);
      drawGrid(ctx, width, height);

      const analyser = getAnalyserRef.current();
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
        rafId = window.requestAnimationFrame(render);
        return;
      }

      if (!buffer || buffer.length !== analyser.fftSize) {
        buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      }
      analyser.getFloatTimeDomainData(buffer);

      // Measure peak amplitude to detect silence and boost subtle signals slightly
      let peak = 0;
      for (let i = 0; i < buffer.length; i++) {
        const abs = Math.abs(buffer[i] ?? 0);
        if (abs > peak) peak = abs;
      }

      const startIdx = peak > 0.005 ? findTriggerIndex(buffer) : 0;
      const sampleCount = Math.floor(buffer.length / 2);
      const ampScale =
        height * 0.44 * (peak > 0.005 ? Math.min(1.6, 0.9 / Math.max(peak, 0.25)) : 1);

      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = color;
      ctx.lineWidth = peak > 0.005 ? 1.5 : 1;
      ctx.globalAlpha = peak > 0.005 ? 0.95 : 0.35;
      if (peak > 0.005) {
        ctx.shadowColor = color;
        ctx.shadowBlur = 7;
      }

      ctx.beginPath();
      for (let i = 0; i < sampleCount; i++) {
        const sample = buffer[startIdx + i] ?? 0;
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

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [active, muted, color]);

  return (
    <div
      className={cn(
        "crt-scope relative overflow-hidden rounded-xs border border-[#2a303d] bg-[#06080b] shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)]",
        className,
      )}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      {label && (
        <span className="pointer-events-none absolute top-0.5 left-1.5 font-mono text-[8px] font-semibold tracking-widest text-muted/70 uppercase">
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
