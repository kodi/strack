import type { ChannelStrip } from "@strack/schema";
import { useCallback } from "react";
import { FaderBay } from "@/components/mixer/FaderBay";
import { Knob } from "@/components/mixer/Knob";
import { strackEngine } from "@/engine/strackEngine";
import { cn } from "@/lib/cn";

const MIN_LPF = 80;
const MAX_LPF = 20000;

function lpfToKnob(hz: number): number {
  const clamped = Math.max(MIN_LPF, Math.min(MAX_LPF, hz));
  return Math.log(clamped / MIN_LPF) / Math.log(MAX_LPF / MIN_LPF);
}

function knobToLpf(pos: number): number {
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

interface ChannelMixerStripProps {
  channel: ChannelStrip;
  index: number;
  playing: boolean;
  anySolo: boolean;
  onUpdate: (patch: Partial<ChannelStrip>) => void;
  onToggleMute: () => void;
  onToggleSolo: () => void;
}

export function ChannelMixerStrip({
  channel,
  index,
  playing,
  anySolo,
  onUpdate,
  onToggleMute,
  onToggleSolo,
}: ChannelMixerStripProps) {
  const isAudible = anySolo ? channel.solo : !channel.muted;
  const shortcutNum = index < 8 ? index + 1 : null;
  const getMeter = useCallback(() => strackEngine.getOrbitMeter(channel.orbit), [channel.orbit]);

  return (
    <div className="bevel-panel relative flex h-full border-t-2 border-r-2 border-t-track-seam border-r-track-seam bg-panel">
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{ backgroundColor: channel.color, opacity: isAudible ? 0.9 : 0.25 }}
      />

      <div className="flex flex-1 items-stretch justify-center gap-5 px-3 pt-2.5 pb-2">
        {/* Controls column: name, M/S pads, pan & filter knobs */}
        <div className="flex w-[96px] shrink-0 flex-col gap-2">
          <div className="flex items-center gap-1.5 font-mono">
            <span className="rounded-xs bg-chassis px-1 py-0.5 text-[9px] font-bold text-muted tabular-nums">
              T{String(index + 1).padStart(2, "0")}
            </span>
            <span
              className={cn(
                "truncate text-[10px] font-bold tracking-wider uppercase",
                isAudible ? "text-bone" : "text-muted",
              )}
              title={channel.name}
            >
              {channel.name}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={onToggleMute}
              className={cn(
                "flex h-6 cursor-pointer items-center justify-center gap-0.5 rounded-xs border font-mono text-[10px] font-bold transition-all",
                channel.muted
                  ? "border-led-red/70 bg-led-red/20 text-led-red shadow-[0_0_10px_rgba(242,95,92,0.2)]"
                  : "border-hairline bg-panel-raised text-muted hover:border-muted/50 hover:text-bone",
              )}
              title={shortcutNum ? `Mute channel (Alt+${shortcutNum})` : "Mute channel"}
              aria-pressed={channel.muted}
            >
              M
            </button>
            <button
              type="button"
              onClick={onToggleSolo}
              className={cn(
                "flex h-6 cursor-pointer items-center justify-center gap-0.5 rounded-xs border font-mono text-[10px] font-bold transition-all",
                channel.solo
                  ? "border-led-amber/80 bg-led-amber/20 text-led-amber shadow-[0_0_10px_rgba(246,183,60,0.22)]"
                  : "border-hairline bg-panel-raised text-muted hover:border-muted/50 hover:text-bone",
              )}
              title={shortcutNum ? `Solo channel (Shift+Alt+${shortcutNum})` : "Solo channel"}
              aria-pressed={channel.solo}
            >
              S
            </button>
          </div>

          <div className="flex justify-between">
            <Knob
              value={channel.pan}
              onChange={(pan) => onUpdate({ pan })}
              defaultValue={0.5}
              bipolar
              color={channel.color}
              label="PAN"
              display={formatPan(channel.pan)}
              ariaLabel={`${channel.name} pan`}
            />
            <Knob
              value={lpfToKnob(channel.lpf)}
              onChange={(pos) => onUpdate({ lpf: knobToLpf(pos) })}
              defaultValue={1}
              color={channel.color}
              label="LPF"
              display={formatLpf(channel.lpf)}
              ariaLabel={`${channel.name} low-pass filter`}
            />
          </div>

          <div className="mt-auto font-mono text-[8px] leading-snug text-muted/70">
            {shortcutNum && (
              <p>
                <span className="text-muted">⌥{shortcutNum}</span> mute ·{" "}
                <span className="text-muted">⇧⌥{shortcutNum}</span> solo
              </p>
            )}
            <p>ORBIT {String(channel.orbit).padStart(2, "0")} · POSTGAIN</p>
          </div>
        </div>

        <FaderBay
          gain={channel.gain}
          onGainChange={(gain) => onUpdate({ gain })}
          color={channel.color}
          ariaLabel={`${channel.name} volume`}
          getMeter={getMeter}
          active={playing}
          dimmed={!isAudible}
          className="w-[100px] shrink-0 self-end"
        />
      </div>
    </div>
  );
}

interface MasterMixerStripProps {
  gain: number;
  onGainChange: (gain: number) => void;
  playing: boolean;
}

export function MasterMixerStrip({ gain, onGainChange, playing }: MasterMixerStripProps) {
  const getMeter = useCallback(() => strackEngine.getMasterMeter(), []);

  return (
    <div className="bevel-panel relative flex h-full flex-col border-t-2 border-r-2 border-t-track-seam border-r-[#434c61] bg-panel-raised px-3 pt-2.5 pb-2">
      <div className="absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(to_right,#38e29d,#f6b73c,#f25f5c)] opacity-80" />

      <div className="mb-1.5 flex items-center justify-between font-mono">
        <span className="text-[10px] font-bold tracking-widest text-bone uppercase">MASTER</span>
        <span className="rounded-xs bg-chassis px-1 py-0.5 text-[8px] font-semibold tracking-wider text-led-green">
          MAIN OUT
        </span>
      </div>

      <FaderBay
        gain={gain}
        onGainChange={onGainChange}
        color="#e8eaef"
        ariaLabel="Master volume"
        getMeter={getMeter}
        active={playing}
        wide
        className="mx-auto mt-auto w-[112px]"
      />
    </div>
  );
}
