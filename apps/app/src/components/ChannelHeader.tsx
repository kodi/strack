import type { ChannelStrip } from "@strack/schema";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { Oscilloscope } from "@/components/Oscilloscope";
import { strackEngine } from "@/engine/strackEngine";
import { cn } from "@/lib/cn";

const MIN_LPF = 80;
const MAX_LPF = 20000;

function lpfToSlider(hz: number): number {
  const clamped = Math.max(MIN_LPF, Math.min(MAX_LPF, hz));
  return Math.log(clamped / MIN_LPF) / Math.log(MAX_LPF / MIN_LPF);
}

function sliderToLpf(pos: number): number {
  const clamped = Math.max(0, Math.min(1, pos));
  if (clamped >= 0.99) return MAX_LPF;
  return Math.round(MIN_LPF * Math.pow(MAX_LPF / MIN_LPF, clamped));
}

function formatLpf(hz: number): string {
  if (hz >= 19900) return "OPEN";
  if (hz >= 1000) return `${(hz / 1000).toFixed(1)}k`;
  return `${Math.round(hz)}`;
}

function formatPan(pan: number): string {
  if (Math.abs(pan - 0.5) < 0.02) return "C";
  const pct = Math.round((pan - 0.5) * 200);
  return pct < 0 ? `L${Math.abs(pct)}` : `R${pct}`;
}

function ChannelActivityLed({ channelId, color }: { channelId: string; color: string }) {
  const dotRef = useRef<HTMLSpanElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = strackEngine.onTrigger((triggeredId) => {
      if (triggeredId !== channelId) return;
      const el = dotRef.current;
      if (!el) return;

      el.style.opacity = "1";
      el.style.transform = "scale(1.25)";
      el.style.boxShadow = `0 0 10px ${color}, 0 0 4px ${color}`;

      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      fadeTimerRef.current = window.setTimeout(() => {
        if (!dotRef.current) return;
        dotRef.current.style.opacity = "0.25";
        dotRef.current.style.transform = "scale(1)";
        dotRef.current.style.boxShadow = "none";
      }, 95);
    });

    return () => {
      unsubscribe();
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, [channelId, color]);

  return (
    <span
      ref={dotRef}
      className="inline-block size-2.5 shrink-0 rounded-full transition-[opacity,transform,box-shadow] duration-100"
      style={{ backgroundColor: color, opacity: 0.25 }}
      title="Live trigger activity"
    />
  );
}

interface ChannelHeaderProps {
  channel: ChannelStrip;
  index: number;
  playing: boolean;
  anySolo: boolean;
  canDelete: boolean;
  onUpdate: (patch: Partial<ChannelStrip>) => void;
  onToggleMute: () => void;
  onToggleSolo: () => void;
  onDelete: () => void;
}

export function ChannelHeader({
  channel,
  index,
  playing,
  anySolo,
  canDelete,
  onUpdate,
  onToggleMute,
  onToggleSolo,
  onDelete,
}: ChannelHeaderProps) {
  const isAudible = anySolo ? channel.solo : !channel.muted;
  const shortcutNum = index < 8 ? index + 1 : null;
  const getOrbitAnalyser = useCallback(
    () => strackEngine.getOrbitAnalyser(channel.orbit),
    [channel.orbit],
  );

  return (
    <div
      className={cn(
        "bevel-panel relative flex flex-col gap-2 border-r-2 border-b-2 border-r-track-seam border-b-track-seam bg-panel p-2.5 transition-opacity",
        !isAudible && "bg-panel/70",
      )}
    >
      {/* Top Color Accent Rail */}
      <div
        className="absolute inset-x-0 top-0 h-[3px] transition-opacity"
        style={{ backgroundColor: channel.color, opacity: isAudible ? 1 : 0.25 }}
      />

      {/* Row 1: LED, Index, Editable Name, Orbit & Delete */}
      <div className="flex items-center gap-1.5 pt-0.5">
        <ChannelActivityLed channelId={channel.id} color={channel.color} />

        <span className="rounded-xs bg-chassis px-1 py-0.5 font-mono text-[10px] font-bold text-muted tabular-nums">
          T{String(index + 1).padStart(2, "0")}
        </span>

        <input
          type="text"
          value={channel.name}
          onChange={(e) => onUpdate({ name: e.target.value })}
          maxLength={32}
          aria-label={`Channel ${index + 1} name`}
          className={cn(
            "min-w-0 flex-1 rounded-xs border border-transparent bg-transparent px-1 py-0.5 font-mono text-xs font-bold tracking-wider uppercase transition-colors hover:border-hairline focus:border-led-cyan/50 focus:bg-chassis focus:outline-none",
            isAudible ? "text-bone" : "text-muted",
          )}
        />

        <span
          className="rounded-xs border border-hairline/80 bg-chassis px-1 py-0.5 font-mono text-[9px] text-muted tabular-nums"
          title={`Default audio orbit ${channel.orbit}`}
        >
          O{channel.orbit}
        </span>

        {canDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="cursor-pointer rounded-xs p-0.5 text-muted/60 transition-colors hover:bg-led-red/15 hover:text-led-red"
            title={`Remove channel ${channel.name}`}
            aria-label={`Remove channel ${channel.name}`}
          >
            <Trash2 className="size-3" />
          </button>
        )}
      </div>

      {/* FT2 Per-Channel Phosphor Oscilloscope */}
      <Oscilloscope
        getAnalyser={getOrbitAnalyser}
        active={playing}
        muted={!isAudible}
        color={channel.color}
        label={`CH ${String(index + 1).padStart(2, "0")}`}
        badge={channel.muted ? "MUTE" : !isAudible ? "DIM" : undefined}
        className="h-11 w-full"
      />

      {/* Row 2: Tactile Mute / Solo Hardware Pads */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleMute}
          className={cn(
            "flex h-6 flex-1 cursor-pointer items-center justify-center gap-1 rounded border font-mono text-[10px] font-bold tracking-wider transition-all",
            channel.muted
              ? "border-led-red/70 bg-led-red/20 text-led-red shadow-[0_0_10px_rgba(242,95,92,0.2)]"
              : "border-hairline bg-panel-raised text-muted hover:border-muted/50 hover:text-bone",
          )}
          title={shortcutNum ? `Mute channel (Alt+${shortcutNum})` : "Mute channel"}
        >
          <span>M</span>
          {shortcutNum && <span className="text-[9px] font-normal opacity-60">⌥{shortcutNum}</span>}
        </button>

        <button
          type="button"
          onClick={onToggleSolo}
          className={cn(
            "flex h-6 flex-1 cursor-pointer items-center justify-center gap-1 rounded border font-mono text-[10px] font-bold tracking-wider transition-all",
            channel.solo
              ? "border-led-amber/80 bg-led-amber/20 text-led-amber shadow-[0_0_10px_rgba(246,183,60,0.22)]"
              : "border-hairline bg-panel-raised text-muted hover:border-muted/50 hover:text-bone",
          )}
          title={shortcutNum ? `Solo channel (Shift+Alt+${shortcutNum})` : "Solo channel"}
        >
          <span>S</span>
          {shortcutNum && (
            <span className="text-[9px] font-normal opacity-60">⇧⌥{shortcutNum}</span>
          )}
        </button>
      </div>

      {/* Row 3: Compact Mixer Controls (Postgain, LPF, Pan) */}
      <div className="space-y-1.5 pt-0.5 font-mono text-[10px]">
        {/* GAIN (.postgain) */}
        <label className="flex items-center gap-2">
          <span className="w-7 text-muted">VOL</span>
          <input
            type="range"
            min={0}
            max={1.5}
            step={0.01}
            value={channel.gain}
            onChange={(e) => onUpdate({ gain: Number(e.target.value) })}
            onDoubleClick={() => onUpdate({ gain: 1 })}
            className="tracker-slider flex-1"
            style={{ accentColor: channel.color }}
            title="Channel Gain (.postgain) — double-click to reset to 1.00"
          />
          <span className="w-8 text-right text-bone/90 tabular-nums">
            {Math.round(channel.gain * 100)}%
          </span>
        </label>

        {/* LPF Cutoff */}
        <label className="flex items-center gap-2">
          <span className="w-7 text-muted">LPF</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.005}
            value={lpfToSlider(channel.lpf)}
            onChange={(e) => onUpdate({ lpf: sliderToLpf(Number(e.target.value)) })}
            onDoubleClick={() => onUpdate({ lpf: MAX_LPF })}
            className="tracker-slider flex-1"
            style={{ accentColor: channel.color }}
            title="Low-pass filter cutoff — double-click to open (20kHz)"
          />
          <span className="w-8 text-right text-bone/90 tabular-nums">{formatLpf(channel.lpf)}</span>
        </label>

        {/* PAN */}
        <label className="flex items-center gap-2">
          <span className="w-7 text-muted">PAN</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={channel.pan}
            onChange={(e) => onUpdate({ pan: Number(e.target.value) })}
            onDoubleClick={() => onUpdate({ pan: 0.5 })}
            className="tracker-slider flex-1"
            style={{ accentColor: channel.color }}
            title="Stereo pan — double-click to center"
          />
          <span className="w-8 text-right text-bone/90 tabular-nums">{formatPan(channel.pan)}</span>
        </label>
      </div>
    </div>
  );
}
