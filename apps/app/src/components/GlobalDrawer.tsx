import { AlertTriangle, Play } from "lucide-react";
import { CodeCellEditor } from "@/components/CodeCellEditor";
import { cn } from "@/lib/cn";

interface GlobalDrawerProps {
  open: boolean;
  code: string;
  dirty: boolean;
  error: string | null;
  onChange: (code: string) => void;
  onEvaluate: () => void;
  onTogglePlay: () => void;
}

export function GlobalDrawer({
  open,
  code,
  dirty,
  error,
  onChange,
  onEvaluate,
  onTogglePlay,
}: GlobalDrawerProps) {
  if (!open) return null;

  return (
    <section className="border-b border-hairline bg-chassis">
      <div className="flex items-center justify-between border-b border-hairline/70 bg-panel/70 px-3 py-1.5 sm:px-4">
        <div className="flex items-center gap-2 font-mono text-[11px]">
          <span className="font-semibold tracking-wider text-led-cyan uppercase">
            Global / Setup Preamble
          </span>
          <span className="hidden text-muted sm:inline">
            — Shared samples(), scales, chords & helpers injected into every cell
          </span>
        </div>

        <button
          type="button"
          onClick={onEvaluate}
          className={cn(
            "inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[11px] font-semibold transition-colors",
            dirty
              ? "border-led-amber/60 bg-led-amber/15 text-led-amber hover:bg-led-amber/25"
              : "border-hairline bg-panel-raised text-bone hover:border-led-cyan/50 hover:text-led-cyan",
          )}
        >
          <Play className="size-3 fill-current" />
          EVAL GLOBAL (⌘↵)
        </button>
      </div>

      <div className="h-36">
        <CodeCellEditor
          value={code}
          onChange={onChange}
          onEvaluate={onEvaluate}
          onTogglePlay={onTogglePlay}
          showLineNumbers
          compact={false}
          placeholder='// samples("github:...") or const chords = "<Cm7 Fm7>"'
        />
      </div>

      {error && (
        <div className="flex items-center gap-2 border-t border-led-red/40 bg-led-red/10 px-4 py-1.5 font-mono text-[11px] text-led-red">
          <AlertTriangle className="size-3.5 shrink-0" />
          <span className="truncate">{error}</span>
        </div>
      )}
    </section>
  );
}
