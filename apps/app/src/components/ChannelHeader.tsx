import type { ChannelStrip } from "@strack/schema";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";
import { Oscilloscope } from "@/components/Oscilloscope";
import { strackEngine } from "@/engine/strackEngine";
import { cn } from "@/lib/cn";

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
  onDelete: () => void;
  onToggleMute: () => void;
  onToggleSolo: () => void;
  /** Show compact Mute/Solo pads (when the mixer console is collapsed). */
  showMuteSolo?: boolean;
  isLast?: boolean;
}

export function ChannelHeader({
  channel,
  index,
  playing,
  anySolo,
  canDelete,
  onUpdate,
  onDelete,
  onToggleMute,
  onToggleSolo,
  showMuteSolo = false,
  isLast = false,
}: ChannelHeaderProps) {
  const isAudible = anySolo ? channel.solo : !channel.muted;
  const getOrbitAnalyser = useCallback(
    () => strackEngine.getOrbitAnalyser(channel.orbit),
    [channel.orbit],
  );

  return (
    <div
      className={cn(
        "bevel-panel relative flex flex-col gap-2 border-b-2 border-b-track-seam bg-panel p-2.5 transition-opacity",
        !isLast && "track-seam-r",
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

        {showMuteSolo && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleMute}
              aria-pressed={channel.muted}
              className={cn(
                "flex size-5 cursor-pointer items-center justify-center rounded-xs border font-mono text-[9px] font-bold transition-colors",
                channel.muted
                  ? "border-led-red/70 bg-led-red/20 text-led-red"
                  : "border-hairline bg-panel-raised text-muted hover:text-bone",
              )}
              title={index < 8 ? `Mute channel (Alt+${index + 1})` : "Mute channel"}
            >
              M
            </button>
            <button
              type="button"
              onClick={onToggleSolo}
              aria-pressed={channel.solo}
              className={cn(
                "flex size-5 cursor-pointer items-center justify-center rounded-xs border font-mono text-[9px] font-bold transition-colors",
                channel.solo
                  ? "border-led-amber/80 bg-led-amber/20 text-led-amber"
                  : "border-hairline bg-panel-raised text-muted hover:text-bone",
              )}
              title={index < 8 ? `Solo channel (Shift+Alt+${index + 1})` : "Solo channel"}
            >
              S
            </button>
          </div>
        )}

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

      {/* FT2 Per-Channel Phosphor Oscilloscope: click to mute, like FT2's channel scopes */}
      <Oscilloscope
        onClick={onToggleMute}
        title={
          (channel.muted ? "Click to unmute" : "Click to mute") +
          (index < 8 ? ` (Alt+${index + 1})` : "")
        }
        getAnalyser={getOrbitAnalyser}
        active={playing}
        muted={!isAudible}
        color={channel.color}
        label={`CH ${String(index + 1).padStart(2, "0")}`}
        badge={channel.muted ? "MUTE" : !isAudible ? "DIM" : undefined}
        className="h-12 w-full"
      />
    </div>
  );
}
