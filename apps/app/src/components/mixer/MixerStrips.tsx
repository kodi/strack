import type { ChannelStrip } from "@strack/schema";
import { useCallback, useEffect, useState } from "react";
import { FaderBay } from "@/components/mixer/FaderBay";
import { Knob } from "@/components/mixer/Knob";
import { strackEngine } from "@/engine/strackEngine";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/cn";
import { MAX_LPQ, type MixerParam } from "@/lib/mixerCode";

type AutomationFlags = Partial<Record<MixerParam, true>>;
type AutomatedValues = Partial<Record<MixerParam, number>>;

/** Live values of automated params (from MIXER code patterns), sampled once per frame while playing. */
function useAutomatedValues(
  channelId: string,
  flags: AutomationFlags | undefined,
  playing: boolean,
): AutomatedValues {
  const [values, setValues] = useState<AutomatedValues>({});
  const key = flags ? Object.keys(flags).sort().join(",") : "";

  useEffect(() => {
    const params = key ? (key.split(",") as MixerParam[]) : [];
    if (!params.length || !playing) {
      setValues({});
      return;
    }
    let rafId = 0;
    let last: AutomatedValues = {};
    const tick = () => {
      const next: AutomatedValues = {};
      let changed = false;
      for (const param of params) {
        const v = strackEngine.sampleAutomation(channelId, param);
        if (v === null) continue;
        next[param] = v;
        const prev = last[param];
        const epsilon = param === "lpf" ? 5 : param === "lpq" ? 0.05 : 0.002;
        if (prev === undefined || Math.abs(prev - v) > epsilon) changed = true;
      }
      if (changed) {
        last = next;
        setValues(next);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [channelId, key, playing]);

  return values;
}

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

// Square-root taper: most of the travel goes to the musical 0..12 range, the top end screams.
function lpqToKnob(q: number): number {
  return Math.sqrt(Math.max(0, Math.min(MAX_LPQ, q)) / MAX_LPQ);
}

function knobToLpq(pos: number): number {
  const clamped = Math.max(0, Math.min(1, pos));
  return Math.round(clamped * clamped * MAX_LPQ * 10) / 10;
}

function formatLpq(q: number): string {
  return q < 10 ? q.toFixed(1) : String(Math.round(q));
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
  /** Params driven by patterns from the MIXER code. */
  automation?: AutomationFlags;
  onUpdate: (patch: Partial<ChannelStrip>) => void;
  onToggleMute: () => void;
  onToggleSolo: () => void;
  isLast?: boolean;
}

export function ChannelMixerStrip({
  channel,
  index,
  playing,
  anySolo,
  automation,
  onUpdate,
  onToggleMute,
  onToggleSolo,
  isLast = false,
}: ChannelMixerStripProps) {
  const live = useAutomatedValues(channel.id, automation, playing);
  const pan = live.pan ?? channel.pan;
  const lpf = live.lpf ?? channel.lpf;
  const lpq = live.lpq ?? (Number.isFinite(channel.lpq) ? channel.lpq : 1);
  const gain = live.gain ?? channel.gain;
  const isAudible = anySolo ? channel.solo : !channel.muted;
  const shortcutNum = index < 8 ? index + 1 : null;
  const getMeter = useCallback(() => strackEngine.getOrbitMeter(channel.orbit), [channel.orbit]);

  return (
    <div
      className={cn(
        "bevel-panel relative flex h-full border-t-2 border-t-track-seam bg-panel",
        !isLast && "track-seam-r",
      )}
    >
      <div
        className="absolute inset-x-0 top-0 h-[2px]"
        style={{ backgroundColor: channel.color, opacity: isAudible ? 0.9 : 0.25 }}
      />

      <div className="flex flex-1 items-stretch justify-center gap-5 px-3 pt-2.5 pb-2">
        {/* Controls column: name, M/S pads, pan & filter knobs */}
        <div className="flex w-[116px] shrink-0 flex-col gap-2">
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
                  ? "border-led-red/70 bg-led-red/20 text-led-red shadow-[0_0_10px_color-mix(in_srgb,var(--color-led-red)_22%,transparent)]"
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
                  ? "border-led-amber/80 bg-led-amber/20 text-led-amber shadow-[0_0_10px_color-mix(in_srgb,var(--color-led-amber)_24%,transparent)]"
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
              value={pan}
              onChange={(next) => onUpdate({ pan: next })}
              defaultValue={0.5}
              bipolar
              color={channel.color}
              label="PAN"
              display={formatPan(pan)}
              ariaLabel={`${channel.name} pan`}
              automated={Boolean(automation?.pan)}
            />
            <Knob
              value={lpfToKnob(lpf)}
              onChange={(pos) => onUpdate({ lpf: knobToLpf(pos) })}
              defaultValue={1}
              color={channel.color}
              label="LPF"
              display={formatLpf(lpf)}
              ariaLabel={`${channel.name} low-pass filter`}
              automated={Boolean(automation?.lpf)}
            />
            <Knob
              value={lpqToKnob(lpq)}
              onChange={(pos) => onUpdate({ lpq: knobToLpq(pos) })}
              defaultValue={lpqToKnob(1)}
              color={channel.color}
              label="RES"
              display={formatLpq(lpq)}
              ariaLabel={`${channel.name} filter resonance`}
              title="Low-pass resonance (lpq). Only heard while LPF is closed below OPEN."
              automated={Boolean(automation?.lpq)}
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
          gain={gain}
          onGainChange={(next) => onUpdate({ gain: next })}
          automated={Boolean(automation?.gain)}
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
  const { activeTheme } = useTheme();

  return (
    <div className="bevel-panel relative flex h-full flex-col border-t-2 border-r-2 border-t-track-seam border-r-track-seam bg-panel-raised px-3 pt-2.5 pb-2">
      <div className="absolute inset-x-0 top-0 h-[2px] bg-[linear-gradient(to_right,var(--color-led-green),var(--color-led-amber),var(--color-led-red))] opacity-80" />

      <div className="mb-1.5 flex items-center justify-between font-mono">
        <span className="text-[10px] font-bold tracking-widest text-bone uppercase">MASTER</span>
        <span className="rounded-xs bg-chassis px-1 py-0.5 text-[8px] font-semibold tracking-wider text-led-green">
          MAIN OUT
        </span>
      </div>

      <FaderBay
        gain={gain}
        onGainChange={onGainChange}
        color={activeTheme.tokens.bone}
        ariaLabel="Master volume"
        getMeter={getMeter}
        active={playing}
        wide
        className="mx-auto mt-auto w-[112px]"
      />
    </div>
  );
}
