import { AlertTriangle, Play, RotateCcw } from "lucide-react";
import { CodeCellEditor } from "@/components/CodeCellEditor";
import { Kbd } from "@/components/Kbd";
import { cn } from "@/lib/cn";

export type DrawerTab = "global" | "mixer";

interface GlobalDrawerProps {
  open: boolean;
  tab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  code: string;
  dirty: boolean;
  error: string | null;
  onChange: (code: string) => void;
  onEvaluate: () => void;
  mixerCode: string;
  /** True while the song has no hand-written block and the code is generated from the strips. */
  mixerDerived: boolean;
  mixerDirty: boolean;
  mixerError: string | null;
  automatedCount: number;
  onMixerChange: (code: string) => void;
  onEvaluateMixer: () => void;
  onRebuildMixer: () => void;
  onTogglePlay: () => void;
}

export function GlobalDrawer({
  open,
  tab,
  onTabChange,
  code,
  dirty,
  error,
  onChange,
  onEvaluate,
  mixerCode,
  mixerDerived,
  mixerDirty,
  mixerError,
  automatedCount,
  onMixerChange,
  onEvaluateMixer,
  onRebuildMixer,
  onTogglePlay,
}: GlobalDrawerProps) {
  if (!open) return null;

  const isMixer = tab === "mixer";
  const activeDirty = isMixer ? mixerDirty : dirty;
  const activeError = isMixer ? mixerError : error;

  return (
    <section className="border-b border-hairline bg-chassis">
      <div className="flex items-center justify-between gap-2 border-b border-hairline/70 bg-panel/70 px-3 py-1.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
          <div className="flex items-center rounded-xs border border-hairline bg-chassis p-0.5 text-[10px]">
            <TabButton active={!isMixer} onClick={() => onTabChange("global")} alert={!!error}>
              GLOBAL
            </TabButton>
            <TabButton active={isMixer} onClick={() => onTabChange("mixer")} alert={!!mixerError}>
              MIXER
            </TabButton>
          </div>
          <span className="hidden truncate text-muted sm:inline">
            {isMixer
              ? "Channel strips as code: edit here or with the faders, both stay in sync"
              : "Shared samples(), scales, chords & helpers injected into every cell"}
          </span>
          {isMixer && automatedCount > 0 && (
            <span
              className="shrink-0 rounded-xs border border-led-amber/50 bg-led-amber/10 px-1.5 py-0.5 text-[9px] font-semibold text-led-amber"
              title="Strip settings currently driven by patterns in this code"
            >
              {automatedCount} AUTO
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isMixer && !mixerDerived && (
            <button
              type="button"
              onClick={onRebuildMixer}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 font-mono text-[10px] text-muted transition-colors hover:border-muted/60 hover:text-bone"
              title="Replace this code with the current fader positions (removes automation and comments)"
            >
              <RotateCcw className="size-3" />
              <span className="hidden sm:inline">REBUILD FROM FADERS</span>
            </button>
          )}
          <button
            type="button"
            onClick={isMixer ? onEvaluateMixer : onEvaluate}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
              activeDirty
                ? "border-led-amber/60 bg-led-amber/15 text-led-amber hover:bg-led-amber/25"
                : "border-hairline bg-panel-raised text-bone hover:border-led-cyan/50 hover:text-led-cyan",
            )}
          >
            <Play className="size-3 fill-current" />
            <span>{isMixer ? "APPLY MIXER" : "EVAL GLOBAL"}</span>
            <Kbd keys={["⌘", "↵"]} tone={activeDirty ? "amber" : "default"} />
          </button>
        </div>
      </div>

      <div className="h-44">
        {isMixer ? (
          <CodeCellEditor
            key="mixer"
            value={mixerCode}
            onChange={onMixerChange}
            onEvaluate={onEvaluateMixer}
            onTogglePlay={onTogglePlay}
            showLineNumbers
            compact={false}
            placeholder="mixer({ drums: { gain: -6 } })"
          />
        ) : (
          <CodeCellEditor
            key="global"
            value={code}
            onChange={onChange}
            onEvaluate={onEvaluate}
            onTogglePlay={onTogglePlay}
            showLineNumbers
            compact={false}
            placeholder='// samples("github:...") or const chords = "<Cm7 Fm7>"'
          />
        )}
      </div>

      {activeError && (
        <div className="flex items-center gap-2 border-t border-led-red/40 bg-led-red/10 px-4 py-1.5 font-mono text-[11px] text-led-red">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span className="truncate">{activeError}</span>
          {isMixer && <span className="shrink-0 text-muted">· last valid mix keeps playing</span>}
        </div>
      )}
    </section>
  );
}

function TabButton({
  active,
  alert,
  onClick,
  children,
}: {
  active: boolean;
  alert: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1 rounded-xs px-2 py-0.5 font-semibold tracking-wider transition-colors",
        active ? "bg-led-cyan/15 text-led-cyan" : "text-muted hover:text-bone",
      )}
    >
      {children}
      {alert && <span className="size-1.5 rounded-full bg-led-red" />}
    </button>
  );
}
