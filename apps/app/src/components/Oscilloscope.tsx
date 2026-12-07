import { useEffect, useRef } from "react";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { hexToRgb, hexToRgba } from "@/lib/theme";

export type OscilloscopeMode = "scope" | "bars" | "spectro";
export type CompactOscilloscopeMode = Exclude<OscilloscopeMode, "spectro">;

const SPECTRO_MIN_HZ = 32;
const SPECTRO_MAX_HZ = 18000;
const SPECTRO_SCROLL_PX_PER_SEC = 75;
const SPECTRO_GUIDES = [
  { hz: 100, label: "100" },
  { hz: 1000, label: "1k" },
  { hz: 8000, label: "8k" },
] as const;

interface SpectroRowMap {
  height: number;
  fftSize: number;
  sampleRate: number;
  maxHz: number;
  b0: Uint16Array;
  b1: Uint16Array;
  frac: Float32Array;
  interpolate: Uint8Array;
}

function buildSpectroLut(
  well: string,
  color: string,
  ledAmber: string,
  ledRed: string,
  bone: string,
): Uint8ClampedArray {
  const wellRgb = hexToRgb(well);
  const colorRgb = hexToRgb(color);
  const amberRgb = hexToRgb(ledAmber);
  const redRgb = hexToRgb(ledRed);
  const boneRgb = hexToRgb(bone);

  const lowTint = {
    r: wellRgb.r + (colorRgb.r - wellRgb.r) * 0.42,
    g: wellRgb.g + (colorRgb.g - wellRgb.g) * 0.42,
    b: wellRgb.b + (colorRgb.b - wellRgb.b) * 0.42,
  };

  const stops = [
    { pos: 0, rgb: wellRgb },
    { pos: 0.22, rgb: lowTint },
    { pos: 0.52, rgb: colorRgb },
    { pos: 0.78, rgb: amberRgb },
    { pos: 0.93, rgb: redRgb },
    { pos: 1, rgb: boneRgb },
  ];

  const lut = new Uint8ClampedArray(256 * 4);
  for (let v = 0; v < 256; v++) {
    const off = v * 4;
    if (v <= 10) {
      lut[off] = wellRgb.r;
      lut[off + 1] = wellRgb.g;
      lut[off + 2] = wellRgb.b;
      lut[off + 3] = 255;
      continue;
    }

    const t = Math.pow((v - 10) / 245, 1.35);
    let hiIdx = stops.length - 1;
    for (let s = 1; s < stops.length; s++) {
      if (t <= (stops[s]?.pos ?? 1)) {
        hiIdx = s;
        break;
      }
    }
    const lo = stops[hiIdx - 1] ?? { pos: 0, rgb: wellRgb };
    const hi = stops[hiIdx] ?? { pos: 1, rgb: boneRgb };
    const span = Math.max(1e-6, hi.pos - lo.pos);
    const f = Math.max(0, Math.min(1, (t - lo.pos) / span));

    lut[off] = Math.round(lo.rgb.r + (hi.rgb.r - lo.rgb.r) * f);
    lut[off + 1] = Math.round(lo.rgb.g + (hi.rgb.g - lo.rgb.g) * f);
    lut[off + 2] = Math.round(lo.rgb.b + (hi.rgb.b - lo.rgb.b) * f);
    lut[off + 3] = 255;
  }

  return lut;
}

function buildSpectroRowMap(height: number, fftSize: number, sampleRate: number): SpectroRowMap {
  const nyquist = sampleRate / 2;
  const maxHz = Math.min(SPECTRO_MAX_HZ, nyquist * 0.8);
  const hzPerBin = sampleRate / fftSize;
  const maxBin = Math.max(1, fftSize / 2 - 1);
  const ratio = maxHz / SPECTRO_MIN_HZ;

  const b0 = new Uint16Array(height);
  const b1 = new Uint16Array(height);
  const frac = new Float32Array(height);
  const interpolate = new Uint8Array(height);

  for (let y = 0; y < height; y++) {
    const t0 = (height - 1 - y) / height;
    const t1 = (height - y) / height;
    const raw0 = (SPECTRO_MIN_HZ * Math.pow(ratio, t0)) / hzPerBin;
    const raw1 = (SPECTRO_MIN_HZ * Math.pow(ratio, t1)) / hzPerBin;

    if (raw1 - raw0 < 1) {
      const mid = (raw0 + raw1) * 0.5;
      const lo = Math.max(0, Math.min(maxBin, Math.floor(mid)));
      const hi = Math.max(0, Math.min(maxBin, lo + 1));
      b0[y] = lo;
      b1[y] = hi;
      frac[y] = Math.max(0, Math.min(1, mid - lo));
      interpolate[y] = 1;
    } else {
      const lo = Math.max(0, Math.min(maxBin, Math.floor(raw0)));
      const hi = Math.max(lo, Math.min(maxBin, Math.ceil(raw1)));
      b0[y] = lo;
      b1[y] = hi;
    }
  }

  return { height, fftSize, sampleRate, maxHz, b0, b1, frac, interpolate };
}

interface OscilloscopeProps {
  /** Returns the live WebAudio AnalyserNode to sample, or null if not ready. */
  getAnalyser: () => AnalyserNode | null;
  /** Whether playback is currently active. */
  active: boolean;
  /** Whether the channel is muted/non-audible (dims trace to idle line). */
  muted?: boolean;
  /** Display mode: waveform oscilloscope, FT2 spectrum bars, or scrolling spectrogram. */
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
    const guideTextColor = hexToRgba(mutedHex, 0.55);
    const barIdleColor = hexToRgba(ledGreen, 0.16);

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let spectroRing: HTMLCanvasElement | null = null;
    let spectroRingCtx: CanvasRenderingContext2D | null = null;
    let spectroCol: ImageData | null = null;
    let spectroWriteX = 0;
    let spectroRowMap: SpectroRowMap | null = null;
    const spectroLut =
      mode === "spectro" && active ? buildSpectroLut(well, color, ledAmber, ledRed, bone) : null;

    const syncSpectroRing = (nextW: number, nextH: number) => {
      if (mode !== "spectro" || !active) return;
      const prevRing = spectroRing;
      const prevW = prevRing?.width ?? 0;
      const prevH = prevRing?.height ?? 0;
      if (prevRing && prevW === nextW && prevH === nextH) return;

      const nextRing = document.createElement("canvas");
      nextRing.width = nextW;
      nextRing.height = nextH;
      const nextCtx = nextRing.getContext("2d");
      if (!nextCtx) return;

      nextCtx.fillStyle = well;
      nextCtx.fillRect(0, 0, nextW, nextH);

      if (prevRing && prevW > 0 && prevH > 0) {
        // Unwrap existing ring buffer right-aligned into the resized canvas so history is preserved
        const oldRightLen = prevW - spectroWriteX;
        const destOffset = nextW - prevW;
        if (oldRightLen > 0) {
          nextCtx.drawImage(
            prevRing,
            spectroWriteX,
            0,
            oldRightLen,
            prevH,
            destOffset,
            0,
            oldRightLen,
            nextH,
          );
        }
        if (spectroWriteX > 0) {
          nextCtx.drawImage(
            prevRing,
            0,
            0,
            spectroWriteX,
            prevH,
            destOffset + oldRightLen,
            0,
            spectroWriteX,
            nextH,
          );
        }
      }

      spectroRing = nextRing;
      spectroRingCtx = nextCtx;
      spectroCol = nextCtx.createImageData(1, nextH);
      spectroWriteX = 0;
      spectroRowMap = null;
    };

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

    const drawSpectroGuides = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      maxHz: number,
    ) => {
      const logSpan = Math.log(maxHz / SPECTRO_MIN_HZ);
      if (logSpan <= 0) return;

      c.save();
      c.strokeStyle = gridColor;
      c.fillStyle = guideTextColor;
      c.lineWidth = 1;
      c.font = "600 8px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";
      c.textAlign = "right";
      c.textBaseline = "bottom";

      for (const guide of SPECTRO_GUIDES) {
        if (guide.hz >= maxHz) continue;
        const t = Math.log(guide.hz / SPECTRO_MIN_HZ) / logSpan;
        const y = Math.round(h * (1 - t)) + 0.5;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
        c.fillText(guide.label, w - 4, y - 1.5);
      }
      c.restore();
    };

    const drawIdle = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = well;
      ctx.fillRect(0, 0, width, height);

      if (mode === "spectro") {
        drawSpectroGuides(ctx, width, height, SPECTRO_MAX_HZ);
        return;
      }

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

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      syncSpectroRing(width, height);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (!active) drawIdle();
    });
    ro.observe(canvas);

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
    let lastFrameTime = performance.now();
    let scrollCarry = 0;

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
      const sampleCount = Math.min(512, Math.floor(timeBuffer.length / 2));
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

    const renderSpectro = (analyser: AnalyserNode | null, now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      syncSpectroRing(width, height);
      if (!spectroRing || !spectroRingCtx || !spectroCol || !spectroLut) return;

      scrollCarry += dt * SPECTRO_SCROLL_PX_PER_SEC;
      const steps = Math.min(4, Math.floor(scrollCarry));
      if (steps > 0) {
        scrollCarry -= steps;
        const colData = spectroCol.data;

        if (!analyser || muted) {
          const r = spectroLut[0] ?? 0;
          const g = spectroLut[1] ?? 0;
          const b = spectroLut[2] ?? 0;
          for (let y = 0; y < height; y++) {
            const off = y * 4;
            colData[off] = r;
            colData[off + 1] = g;
            colData[off + 2] = b;
            colData[off + 3] = 255;
          }
        } else {
          if (!freqBuffer || freqBuffer.length !== analyser.frequencyBinCount) {
            freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          }
          analyser.getByteFrequencyData(freqBuffer);

          const sampleRate = analyser.context.sampleRate || 48000;
          if (
            !spectroRowMap ||
            spectroRowMap.height !== height ||
            spectroRowMap.fftSize !== analyser.fftSize ||
            spectroRowMap.sampleRate !== sampleRate
          ) {
            spectroRowMap = buildSpectroRowMap(height, analyser.fftSize, sampleRate);
          }

          const { b0, b1, frac, interpolate } = spectroRowMap;
          for (let y = 0; y < height; y++) {
            let val = 0;
            if (interpolate[y]) {
              const v0 = freqBuffer[b0[y] ?? 0] ?? 0;
              const v1 = freqBuffer[b1[y] ?? 0] ?? 0;
              val = Math.round(v0 + (v1 - v0) * (frac[y] ?? 0));
            } else {
              const lo = b0[y] ?? 0;
              const hi = b1[y] ?? 0;
              for (let b = lo; b <= hi; b++) {
                const v = freqBuffer[b] ?? 0;
                if (v > val) val = v;
              }
            }
            const lutOff = val * 4;
            const pixOff = y * 4;
            colData[pixOff] = spectroLut[lutOff] ?? 0;
            colData[pixOff + 1] = spectroLut[lutOff + 1] ?? 0;
            colData[pixOff + 2] = spectroLut[lutOff + 2] ?? 0;
            colData[pixOff + 3] = 255;
          }
        }

        for (let s = 0; s < steps; s++) {
          spectroRingCtx.putImageData(spectroCol, spectroWriteX, 0);
          spectroWriteX = (spectroWriteX + 1) % width;
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const rightLen = width - spectroWriteX;
      if (rightLen > 0) {
        ctx.drawImage(spectroRing, spectroWriteX, 0, rightLen, height, 0, 0, rightLen, height);
      }
      if (spectroWriteX > 0) {
        ctx.drawImage(spectroRing, 0, 0, spectroWriteX, height, rightLen, 0, spectroWriteX, height);
      }
      drawSpectroGuides(ctx, width, height, spectroRowMap?.maxHz ?? SPECTRO_MAX_HZ);
    };

    const render = (now: number) => {
      const analyser = getAnalyserRef.current();
      if (mode === "spectro") {
        renderSpectro(analyser, now);
      } else if (mode === "bars") {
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
        "hw-well relative overflow-hidden rounded-[2px] border border-hairline/90",
        interactive &&
          "cursor-pointer transition-colors hover:border-muted/50 focus-visible:border-led-cyan focus-visible:outline-none",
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
