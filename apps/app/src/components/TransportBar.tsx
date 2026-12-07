import type { QuantizeCycles } from "@strack/schema";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Keyboard,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  Plus,
  Share2,
  SlidersVertical,
  Square,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Oscilloscope, type CompactOscilloscopeMode } from "@/components/Oscilloscope";
import type { SettingsTab } from "@/components/SettingsModal";
import { strackEngine } from "@/engine/strackEngine";
import { useTheme } from "@/hooks/useTheme";
import { APP_VERSION } from "@/lib/changelog";
import { cn } from "@/lib/cn";

const QUANTIZE_OPTIONS: Array<{ value: QuantizeCycles; label: string }> = [
  { value: 0, label: "OFF" },
  { value: 1, label: "1" },
  { value: 2, label: "2" },
  { value: 4, label: "4" },
];

export type SaveState = "saved" | "saving" | "error";

interface TransportBarProps {
  title: string;
  onTitleChange: (title: string) => void;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  quantize: QuantizeCycles;
  onQuantizeChange: (q: QuantizeCycles) => void;
  playing: boolean;
  loadingSamples: boolean;
  samplesReady: boolean;
  onTogglePlay: () => void;
  globalOpen: boolean;
  onToggleGlobal: () => void;
  hasGlobalError: boolean;
  globalDirty: boolean;
  onAddChannel: () => void;
  onAddScene: () => void;
  canAddChannel: boolean;
  canAddScene: boolean;
  masterScopeMode: CompactOscilloscopeMode;
  onToggleMasterScopeMode: () => void;
  masterScopeExpanded: boolean;
  onToggleMasterScopeExpanded: () => void;
  mixerOpen: boolean;
  onToggleMixer: () => void;
  saveState: SaveState;
  onOpenShare: () => void;
  onOpenChangelog: () => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  changelogUnseen: boolean;
}

export function TransportBar({
  title,
  onTitleChange,
  bpm,
  onBpmChange,
  quantize,
  onQuantizeChange,
  playing,
  loadingSamples,
  samplesReady,
  onTogglePlay,
  globalOpen,
  onToggleGlobal,
  hasGlobalError,
  globalDirty,
  onAddChannel,
  onAddScene,
  canAddChannel,
  canAddScene,
  masterScopeMode,
  onToggleMasterScopeMode,
  masterScopeExpanded,
  onToggleMasterScopeExpanded,
  mixerOpen,
  onToggleMixer,
  saveState,
  onOpenShare,
  onOpenChangelog,
  onOpenSettings,
  changelogUnseen,
}: TransportBarProps) {
  const [cyclePos, setCyclePos] = useState(0);
  const [showKeys, setShowKeys] = useState(false);
  const { activeTheme } = useTheme();
  const getMasterAnalyser = useCallback(() => strackEngine.getMasterAnalyser(), []);

  useEffect(() => {
    if (!playing) {
      setCyclePos(0);
      return;
    }

    let rafId = 0;
    let lastStep = -1;
    const tick = () => {
      // Re-render only when the shown cycle/beat changes, not on every frame
      const cycle = strackEngine.getCycle();
      const step = Math.floor(cycle * 4);
      if (step !== lastStep) {
        lastStep = step;
        setCyclePos(step / 4);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing]);

  const wholeCycle = Math.floor(cyclePos);
  const beatIndex = Math.floor((cyclePos - wholeCycle) * 4);
  const cycleDisplay = String(wholeCycle + (playing ? 1 : 0)).padStart(3, "0");

  return (
    <header className="bevel-panel relative z-30 flex flex-wrap items-center justify-between gap-3 border-b-2 border-track-seam bg-panel px-3 py-2 sm:px-4">
      {/* Brand + Song Title */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-block size-2.5 rounded-full transition-all duration-150",
              playing
                ? "bg-led-green shadow-[0_0_10px_var(--color-led-green)]"
                : "bg-hairline ring-1 ring-muted/40",
            )}
          />
          <span className="font-mono text-sm font-bold tracking-widest text-bone">STRACK</span>
          <button
            type="button"
            onClick={onOpenChangelog}
            className="relative inline-flex cursor-pointer items-center rounded border border-hairline bg-chassis px-1.5 py-0.5 font-mono text-[10px] text-muted transition-colors hover:border-led-green/50 hover:text-led-green"
            title={changelogUnseen ? `What's new in v${APP_VERSION}` : "What's new: changelog"}
            aria-label={`Version ${APP_VERSION}, what's new`}
          >
            v{APP_VERSION}
            {changelogUnseen && (
              <span className="absolute -top-1 -right-1 size-1.5 rounded-full bg-led-green shadow-[0_0_6px_var(--color-led-green)]" />
            )}
          </button>
        </div>

        <div className="hidden h-5 w-px bg-hairline sm:block" />

        <div className="flex items-center gap-1">
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Track title"
            maxLength={100}
            className="w-36 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs font-medium tracking-wide text-bone transition-colors hover:border-hairline focus:border-led-cyan/60 focus:bg-chassis focus:outline-none sm:w-48"
          />
          <span
            role="status"
            className={cn(
              "inline-block size-1.5 shrink-0 rounded-full transition-colors",
              saveState === "saved" && "bg-led-green/70",
              saveState === "saving" && "bg-led-amber shadow-[0_0_6px_var(--color-led-amber)]",
              saveState === "error" && "bg-led-red shadow-[0_0_6px_var(--color-led-red)]",
            )}
            title={
              saveState === "saved"
                ? "Saved in this browser"
                : saveState === "saving"
                  ? "Saving…"
                  : "Not saved: this browser's storage is full or turned off"
            }
            aria-label={
              saveState === "saved" ? "Saved" : saveState === "saving" ? "Saving" : "Not saved"
            }
          />
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border border-hairline bg-panel-raised px-2.5 font-mono text-[11px] font-medium text-muted transition-colors hover:border-led-cyan/50 hover:text-led-cyan"
          title="Share link, .strack.json file, Strudel code"
        >
          <Share2 className="size-3.5" />
          <span className="hidden sm:inline">SHARE</span>
        </button>

        <span
          className={cn(
            "hidden items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] uppercase lg:inline-flex",
            loadingSamples
              ? "border-led-amber/40 bg-led-amber/10 text-led-amber"
              : samplesReady
                ? "border-led-green/30 bg-led-green/10 text-led-green"
                : "border-hairline bg-panel-raised text-muted",
          )}
          title="Standard Strudel synth & community sample packs"
        >
          <Volume2 className="size-3" />
          {loadingSamples ? "LOADING SAMPLES" : samplesReady ? "SAMPLES READY" : "AUDIO STANDBY"}
        </span>
      </div>

      {/* Center Transport Controls */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {/* Play / Stop */}
        <button
          type="button"
          onClick={onTogglePlay}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-3 font-mono text-xs font-semibold tracking-wider transition-all",
            playing
              ? "border-led-green/60 bg-led-green/15 text-led-green shadow-[0_0_14px_color-mix(in_srgb,var(--color-led-green)_22%,transparent)] hover:bg-led-green/25"
              : "border-hairline bg-panel-raised text-bone hover:border-led-green/50 hover:text-led-green",
          )}
          title="Play / Stop (Cmd/Ctrl+. or Space outside editor)"
        >
          {playing ? (
            <Square className="size-3 fill-current" />
          ) : (
            <Play className="size-3 fill-current" />
          )}
          {playing ? "STOP" : "PLAY"}
        </button>

        {/* BPM Hardware Readout */}
        <div className="flex h-8 items-center rounded border border-hairline bg-chassis px-2 font-mono">
          <span className="mr-1.5 text-[10px] tracking-wider text-muted">BPM</span>
          <input
            type="number"
            min={20}
            max={300}
            step={1}
            value={bpm}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (Number.isFinite(parsed)) {
                onBpmChange(Math.max(20, Math.min(300, parsed)));
              }
            }}
            aria-label="Tempo BPM"
            className="w-12 bg-transparent text-right text-xs font-semibold text-led-amber tabular-nums focus:outline-none"
          />
        </div>

        {/* Quantize Segmented Switch */}
        <div className="flex h-8 items-center rounded border border-hairline bg-chassis p-0.5 font-mono text-[10px]">
          <span className="px-1.5 tracking-wider text-muted">Q</span>
          {QUANTIZE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onQuantizeChange(opt.value)}
              className={cn(
                "h-6 cursor-pointer rounded-sm px-2 font-semibold transition-colors",
                quantize === opt.value
                  ? "bg-led-amber/20 text-led-amber ring-1 ring-led-amber/50"
                  : "text-muted hover:text-bone",
              )}
              title={
                opt.value === 0
                  ? "Instant pattern/scene switching"
                  : `Quantize pattern/scene switches to ${opt.value} cycle${opt.value > 1 ? "s" : ""}`
              }
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Digital Cycle / Beat Counter */}
        <div className="relative hidden h-8 items-center gap-2 overflow-hidden rounded-xs border border-hairline bg-well px-2.5 font-mono sm:flex">
          <span className="text-xs font-bold text-led-cyan tabular-nums">
            {cycleDisplay}.{playing ? beatIndex + 1 : 1}
          </span>
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3].map((step) => (
              <span
                key={step}
                className={cn(
                  "size-1.5 rounded-full transition-colors duration-75",
                  playing && beatIndex === step
                    ? step === 0
                      ? "bg-led-amber shadow-[0_0_6px_var(--color-led-amber)]"
                      : "bg-led-cyan shadow-[0_0_6px_var(--color-led-cyan)]"
                    : "bg-hairline",
                )}
              />
            ))}
          </div>
        </div>

        {/* FT2 Master Output Oscilloscope / Spectrum Bars + Expand toggle */}
        <div className="hidden items-center gap-1 md:flex">
          <Oscilloscope
            getAnalyser={getMasterAnalyser}
            active={playing && !masterScopeExpanded}
            mode={masterScopeMode}
            color={activeTheme.tokens.ledGreen}
            label={masterScopeMode === "scope" ? "SCOPE" : "BARS"}
            onClick={onToggleMasterScopeMode}
            title="Click to toggle Master display: Oscilloscope / Spectrum Bars"
            className={cn("h-8 w-28 lg:w-36", masterScopeExpanded && "opacity-50")}
          />
          <button
            type="button"
            onClick={onToggleMasterScopeExpanded}
            className={cn(
              "inline-flex h-8 w-7 cursor-pointer items-center justify-center rounded-xs border transition-colors",
              masterScopeExpanded
                ? "border-led-green/60 bg-led-green/15 text-led-green"
                : "border-hairline bg-panel-raised text-muted hover:border-muted/60 hover:text-bone",
            )}
            title={
              masterScopeExpanded
                ? "Collapse full-width Master Analyzer"
                : "Expand Master Analyzer full width"
            }
            aria-label={
              masterScopeExpanded
                ? "Collapse full-width Master Analyzer"
                : "Expand Master Analyzer full width"
            }
          >
            {masterScopeExpanded ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Right Tools: Global Drawer, Add Channel/Scene, Keymap */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleGlobal}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2.5 font-mono text-[11px] font-medium transition-colors",
            hasGlobalError
              ? "border-led-red/60 bg-led-red/15 text-led-red"
              : globalOpen
                ? "border-led-cyan/50 bg-led-cyan/10 text-led-cyan"
                : "border-hairline bg-panel-raised text-muted hover:text-bone",
          )}
          title="Toggle Global / Setup code drawer"
        >
          <Code2 className="size-3.5" />
          <span className="hidden sm:inline">GLOBAL</span>
          {globalDirty && !hasGlobalError && (
            <span className="size-1.5 rounded-full bg-led-amber" title="Unsaved global edits" />
          )}
          {hasGlobalError && <span className="size-1.5 rounded-full bg-led-red" />}
          {globalOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
        </button>

        <button
          type="button"
          onClick={onToggleMixer}
          aria-pressed={mixerOpen}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2.5 font-mono text-[11px] font-medium transition-colors",
            mixerOpen
              ? "border-led-green/50 bg-led-green/10 text-led-green"
              : "border-hairline bg-panel-raised text-muted hover:text-bone",
          )}
          title={mixerOpen ? "Hide mixer console" : "Show mixer console"}
        >
          <SlidersVertical className="size-3.5" />
          <span className="hidden sm:inline">MIXER</span>
        </button>

        <button
          type="button"
          onClick={onAddChannel}
          disabled={!canAddChannel}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 font-mono text-[11px] text-muted transition-colors hover:border-muted/60 hover:text-bone disabled:cursor-not-allowed disabled:opacity-40"
          title="Add Channel column (max 16)"
        >
          <Plus className="size-3" />
          <span>CH</span>
        </button>

        <button
          type="button"
          onClick={onAddScene}
          disabled={!canAddScene}
          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 font-mono text-[11px] text-muted transition-colors hover:border-muted/60 hover:text-bone disabled:cursor-not-allowed disabled:opacity-40"
          title="Add Scene row (max 32)"
        >
          <Plus className="size-3" />
          <span>ROW</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setShowKeys((prev) => !prev)}
            className={cn(
              "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border transition-colors",
              showKeys
                ? "border-led-amber/50 bg-led-amber/10 text-led-amber"
                : "border-hairline bg-panel-raised text-muted hover:text-bone",
            )}
            title="Keyboard performance shortcuts"
            aria-label="Keyboard shortcuts"
          >
            <Keyboard className="size-3.5" />
          </button>

          {showKeys && (
            <div className="absolute right-0 mt-2 w-72 rounded-lg border border-hairline bg-panel-raised p-3 font-mono text-[11px] shadow-2xl">
              <div className="mb-2 flex items-center justify-between border-b border-hairline pb-1.5 text-[10px] font-semibold tracking-wider text-bone uppercase">
                <span>Performance Shortcuts</span>
                <button
                  type="button"
                  onClick={() => setShowKeys(false)}
                  className="cursor-pointer text-muted hover:text-bone"
                >
                  ESC
                </button>
              </div>
              <dl className="space-y-1.5 text-muted">
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">⌘ / Ctrl + Enter</dt>
                  <dd>Eval active cell</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">⌘ / Ctrl + .</dt>
                  <dd>Play / Stop</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">Space</dt>
                  <dd>Play / Stop (outside editor)</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">⌘ / Ctrl + B</dt>
                  <dd>Toggle library sidebar</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">Alt + 1..8</dt>
                  <dd>Instant Mute ch 1–8</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">Shift + Alt + 1..8</dt>
                  <dd>Instant Solo ch 1–8</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-bone">Alt + ↑ / ↓</dt>
                  <dd>Queue prev / next scene</dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenSettings("theme")}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-led-cyan/50 hover:text-led-cyan"
          title={`Theme & Settings (${activeTheme.name})`}
          aria-label="Theme and settings"
        >
          <Palette className="size-3.5" />
        </button>

        <AccountMenu onOpenSettings={() => onOpenSettings("account")} />
      </div>
    </header>
  );
}
