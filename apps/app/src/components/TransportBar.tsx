import type { QuantizeCycles } from "@strack/schema";
import {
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
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Kbd } from "@/components/Kbd";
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
  const keysMenuRef = useRef<HTMLDivElement | null>(null);
  const bpmDragRef = useRef<{ startY: number; startBpm: number; pointerId: number } | null>(null);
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

  useEffect(() => {
    if (!showKeys) return;
    const onPointerDown = (e: PointerEvent) => {
      if (keysMenuRef.current && !keysMenuRef.current.contains(e.target as Node)) {
        setShowKeys(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowKeys(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showKeys]);

  const wholeCycle = Math.floor(cyclePos);
  const beatIndex = Math.floor((cyclePos - wholeCycle) * 4);
  const cycleDisplay = String(wholeCycle + (playing ? 1 : 0)).padStart(3, "0");

  return (
    <header className="bevel-panel relative z-30 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-track-seam bg-panel px-3 select-none lg:grid lg:grid-cols-[1fr_auto_1fr]">
      {/* Left Zone: Brand + Track Identity */}
      <div className="flex min-w-0 items-center gap-2">
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className={cn(
              "inline-block size-2 rounded-full transition-all duration-150",
              playing ? "bg-led-green shadow-[0_0_8px_var(--color-led-green)]" : "bg-muted/35",
            )}
          />
          <span className="font-mono text-[12px] font-bold tracking-[0.2em] text-bone">STRACK</span>
          <button
            type="button"
            onClick={onOpenChangelog}
            className="relative inline-flex cursor-pointer items-center px-1 py-0.5 font-mono text-[9.5px] text-muted/75 transition-colors hover:text-bone"
            title={changelogUnseen ? `What's new in v${APP_VERSION}` : "What's new: changelog"}
            aria-label={`Version ${APP_VERSION}, what's new`}
          >
            v{APP_VERSION}
            {changelogUnseen && (
              <span className="ml-1 inline-block size-1.5 rounded-full bg-led-green shadow-[0_0_5px_var(--color-led-green)]" />
            )}
          </button>
        </div>

        <div className="hidden h-4 w-px shrink-0 bg-hairline sm:block" />

        <div className="flex min-w-0 items-center gap-1">
          <span
            role="status"
            className={cn(
              "inline-block size-1.5 shrink-0 rounded-full transition-colors",
              saveState === "saved" && "bg-led-green/55",
              saveState === "saving" && "bg-led-amber shadow-[0_0_5px_var(--color-led-amber)]",
              saveState === "error" && "bg-led-red shadow-[0_0_5px_var(--color-led-red)]",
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
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            aria-label="Track title"
            maxLength={100}
            className="w-28 min-w-0 rounded-[2px] border border-transparent bg-transparent px-1.5 py-0.5 text-[12.5px] font-medium tracking-[-0.01em] text-bone transition-colors hover:border-hairline focus:border-led-cyan/50 focus:bg-well focus:outline-none sm:w-36 xl:w-44"
          />
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-[2px] px-2 text-[11px] font-medium text-muted transition-colors hover:bg-panel-raised hover:text-bone"
          title="Share link, .strack.json file, Strudel code"
        >
          <Share2 className="size-3.5" />
          <span className="hidden xl:inline">Share</span>
        </button>
      </div>

      {/* Center Zone: Unified Recessed Hardware Transport & LCD Bridge */}
      <div className="flex shrink-0 items-center justify-center">
        <div className="hw-well flex h-7 items-stretch overflow-hidden rounded-[2px] border border-hairline">
          {/* Primary Play / Stop Transport Key */}
          <button
            type="button"
            onClick={onTogglePlay}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 border-r border-hairline px-3 font-mono text-[11px] font-semibold tracking-wider transition-all",
              playing
                ? "bg-led-green/18 text-led-green shadow-[inset_0_0_12px_color-mix(in_srgb,var(--color-led-green)_18%,transparent)] hover:bg-led-green/25"
                : "bg-panel-raised/90 text-bone hover:bg-panel-raised hover:text-led-green",
            )}
            title="Play / Stop (Cmd/Ctrl+. or Space outside editor)"
          >
            {playing ? (
              <Square className="size-2.5 fill-current" />
            ) : (
              <Play className="size-2.5 fill-current text-led-green" />
            )}
            <span>{playing ? "STOP" : "PLAY"}</span>
          </button>

          {/* BPM LCD Readout (drag label up/down or click number to edit) */}
          <div className="flex items-center border-r border-hairline px-2 font-mono">
            <span
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                bpmDragRef.current = { startY: e.clientY, startBpm: bpm, pointerId: e.pointerId };
              }}
              onPointerMove={(e) => {
                const drag = bpmDragRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                const delta = Math.round((drag.startY - e.clientY) / (e.shiftKey ? 4 : 2));
                const next = Math.max(20, Math.min(300, drag.startBpm + delta));
                if (next !== bpm) onBpmChange(next);
              }}
              onPointerUp={(e) => {
                if (bpmDragRef.current?.pointerId === e.pointerId) bpmDragRef.current = null;
              }}
              onPointerCancel={(e) => {
                if (bpmDragRef.current?.pointerId === e.pointerId) bpmDragRef.current = null;
              }}
              title="Drag up/down to scrub BPM (Shift = fine)"
              className="mr-1.5 cursor-ns-resize text-[9px] font-medium tracking-wider text-muted/80 select-none hover:text-bone"
            >
              BPM
            </span>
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
              className="w-9 bg-transparent text-right text-[12px] font-semibold text-led-amber tabular-nums focus:outline-none"
            />
          </div>

          {/* Quantize Segmented Strip */}
          <div className="flex items-center border-r border-hairline px-1 font-mono text-[10px]">
            <span className="px-1 text-[9px] font-medium tracking-wider text-muted/75">Q</span>
            {QUANTIZE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onQuantizeChange(opt.value)}
                className={cn(
                  "h-5 cursor-pointer rounded-[1px] px-1.5 font-semibold transition-colors",
                  quantize === opt.value
                    ? "bg-led-amber/18 text-led-amber"
                    : "text-muted/80 hover:text-bone",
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

          {/* Cycle / Beat LCD Counter */}
          <div className="hidden items-center gap-2 border-r border-hairline px-2.5 font-mono sm:flex">
            <span className="text-[11.5px] font-semibold text-led-cyan tabular-nums">
              {cycleDisplay}.{playing ? beatIndex + 1 : 1}
            </span>
            <div className="flex items-center gap-[3px]">
              {[0, 1, 2, 3].map((step) => (
                <span
                  key={step}
                  className={cn(
                    "h-2 w-[3px] rounded-[0.5px] transition-colors duration-75",
                    playing && beatIndex === step
                      ? step === 0
                        ? "bg-led-amber shadow-[0_0_5px_var(--color-led-amber)]"
                        : "bg-led-cyan shadow-[0_0_5px_var(--color-led-cyan)]"
                      : "bg-hairline",
                  )}
                />
              ))}
            </div>
          </div>

          {/* Integrated Master Scope + Expand Trigger */}
          <div className="hidden items-stretch md:flex">
            <Oscilloscope
              getAnalyser={getMasterAnalyser}
              active={playing && !masterScopeExpanded}
              mode={masterScopeMode}
              color={activeTheme.tokens.ledGreen}
              label={masterScopeMode === "scope" ? "SCOPE" : "BARS"}
              onClick={onToggleMasterScopeMode}
              title="Click to toggle Master display: Oscilloscope / Spectrum Bars"
              className={cn(
                "h-full w-24 rounded-none border-0 lg:w-32",
                masterScopeExpanded && "opacity-45",
              )}
            />
            <button
              type="button"
              onClick={onToggleMasterScopeExpanded}
              className={cn(
                "inline-flex w-6 cursor-pointer items-center justify-center border-l border-hairline transition-colors",
                masterScopeExpanded
                  ? "bg-led-green/15 text-led-green"
                  : "bg-panel/60 text-muted/80 hover:bg-panel-raised hover:text-bone",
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
                <Minimize2 className="size-3" />
              ) : (
                <Maximize2 className="size-3" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Right Zone: Joined Workspace Toggles & Quiet Utilities */}
      <div className="flex shrink-0 items-center justify-end gap-1.5">
        {/* Joined Panel Toggles: Global | Mixer */}
        <div className="flex h-7 items-stretch overflow-hidden rounded-[2px] border border-hairline bg-chassis/70 text-[11px] font-medium">
          <button
            type="button"
            onClick={onToggleGlobal}
            aria-pressed={globalOpen}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 border-r border-hairline px-2 transition-colors",
              hasGlobalError
                ? "bg-led-red/15 text-led-red"
                : globalOpen
                  ? "bg-panel-raised text-led-cyan"
                  : "text-muted hover:bg-panel-raised/60 hover:text-bone",
            )}
            title="Toggle Global & Mixer Code drawer"
          >
            <Code2 className="size-3.5" />
            <span className="hidden sm:inline">Code</span>
            {globalDirty && !hasGlobalError && (
              <span className="size-1.5 rounded-full bg-led-amber" title="Unsaved global edits" />
            )}
            {hasGlobalError && <span className="size-1.5 rounded-full bg-led-red" />}
          </button>

          <button
            type="button"
            onClick={onToggleMixer}
            aria-pressed={mixerOpen}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 px-2 transition-colors",
              mixerOpen
                ? "bg-panel-raised text-bone"
                : "text-muted hover:bg-panel-raised/60 hover:text-bone",
            )}
            title={mixerOpen ? "Hide mixer console" : "Show mixer console"}
          >
            <SlidersVertical
              className={cn("size-3.5", mixerOpen ? "text-led-green" : "text-current")}
            />
            <span className="hidden sm:inline">Mixer</span>
          </button>
        </div>

        {/* Joined Matrix Add Actions: +Track | +Scene */}
        <div className="flex h-7 items-stretch overflow-hidden rounded-[2px] border border-hairline bg-chassis/70 font-mono text-[10px] font-medium">
          <button
            type="button"
            onClick={onAddChannel}
            disabled={!canAddChannel}
            className="inline-flex cursor-pointer items-center gap-0.5 border-r border-hairline px-2 text-muted transition-colors hover:bg-panel-raised hover:text-bone disabled:cursor-not-allowed disabled:opacity-35"
            title="Add Track column (max 16)"
          >
            <Plus className="size-3" />
            <span>TRK</span>
          </button>
          <button
            type="button"
            onClick={onAddScene}
            disabled={!canAddScene}
            className="inline-flex cursor-pointer items-center gap-0.5 px-2 text-muted transition-colors hover:bg-panel-raised hover:text-bone disabled:cursor-not-allowed disabled:opacity-35"
            title="Add Scene row (max 32)"
          >
            <Plus className="size-3" />
            <span>ROW</span>
          </button>
        </div>

        <div className="hidden h-4 w-px bg-hairline sm:block" />

        {/* Quiet Utility Icons */}
        <div className="flex items-center gap-0.5">
          <div ref={keysMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowKeys((prev) => !prev)}
              className={cn(
                "inline-flex size-7 cursor-pointer items-center justify-center rounded-[2px] transition-colors",
                showKeys
                  ? "bg-panel-raised text-led-amber"
                  : "text-muted hover:bg-panel-raised hover:text-bone",
              )}
              title="Keyboard performance shortcuts"
              aria-label="Keyboard shortcuts"
            >
              <Keyboard className="size-3.5" />
            </button>

            {showKeys && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-[3px] border border-track-seam bg-panel p-3 text-[11px] shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-hairline pb-1.5 text-[10px] font-semibold tracking-wider text-bone uppercase">
                  <span>Performance Shortcuts</span>
                  <button
                    type="button"
                    onClick={() => setShowKeys(false)}
                    className="cursor-pointer font-mono text-[9.5px] text-muted hover:text-bone"
                  >
                    ESC
                  </button>
                </div>
                <dl className="space-y-2 text-[11px] text-muted">
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⌘", "↵"]} />
                    </dt>
                    <dd>Eval active cell</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⌘", "."]} />
                    </dt>
                    <dd>Play / Stop</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["Space"]} />
                    </dt>
                    <dd>Play / Stop (outside editor)</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⌘", "B"]} />
                    </dt>
                    <dd>Toggle library sidebar</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⌥", "1–8"]} />
                    </dt>
                    <dd>Instant Mute ch 1–8</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⇧", "⌥", "1–8"]} />
                    </dt>
                    <dd>Instant Solo ch 1–8</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>
                      <Kbd keys={["⌥", "↑ / ↓"]} />
                    </dt>
                    <dd>Queue prev / next scene</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenSettings("theme")}
            className="inline-flex size-7 cursor-pointer items-center justify-center rounded-[2px] text-muted transition-colors hover:bg-panel-raised hover:text-bone"
            title={`Theme & Settings (${activeTheme.name})`}
            aria-label="Theme and settings"
          >
            <Palette className="size-3.5" />
          </button>

          <AccountMenu onOpenSettings={() => onOpenSettings("account")} />
        </div>
      </div>
    </header>
  );
}
