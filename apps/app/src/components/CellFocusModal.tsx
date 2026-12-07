import type { ChannelStrip, SceneRow } from "@strack/schema";
import { AlertTriangle, Play, X } from "lucide-react";
import { useEffect } from "react";
import { CodeCellEditor } from "@/components/CodeCellEditor";
import { Kbd } from "@/components/Kbd";

interface CellFocusModalProps {
  channel: ChannelStrip;
  scene: SceneRow;
  code: string;
  dirty: boolean;
  error?: string;
  onChange: (nextCode: string) => void;
  onEvaluate: () => void;
  onTogglePlay: () => void;
  onClose: () => void;
}

export function CellFocusModal({
  channel,
  scene,
  code,
  dirty,
  error,
  onChange,
  onEvaluate,
  onTogglePlay,
  onClose,
}: CellFocusModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-backdrop p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[72vh] w-full max-w-3xl flex-col overflow-hidden rounded-[3px] border border-track-seam bg-chassis shadow-2xl">
        <div
          className="flex items-center justify-between border-b border-hairline bg-panel px-4 py-2.5"
          style={{ borderTop: `2px solid ${channel.color}` }}
        >
          <div className="flex items-center gap-2 font-mono text-xs">
            <span className="size-2.5 rounded-full" style={{ backgroundColor: channel.color }} />
            <span className="font-semibold text-bone uppercase">{channel.name}</span>
            <span className="text-muted">/</span>
            <span className="text-muted uppercase">{scene.name}</span>
            {dirty && (
              <span className="rounded border border-led-amber/50 bg-led-amber/15 px-1.5 py-0.5 text-[10px] text-led-amber">
                MODIFIED
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onEvaluate}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-led-green/50 bg-led-green/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-led-green hover:bg-led-green/25"
            >
              <Play className="size-3 fill-current" />
              <span>EVAL</span>
              <Kbd keys={["⌘", "↵"]} tone="green" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 font-mono text-[11px] text-muted hover:text-bone"
              aria-label="Close expanded editor"
            >
              <X className="size-3.5" />
              ESC
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1">
          <CodeCellEditor
            value={code}
            onChange={onChange}
            onEvaluate={onEvaluate}
            onTogglePlay={onTogglePlay}
            showLineNumbers
            compact={false}
            autoFocus
            placeholder='// Write Strudel pattern expression, e.g. s("bd*4, [- hh]*4")'
          />
        </div>

        {error && (
          <div className="flex items-center gap-2 border-t border-led-red/40 bg-led-red/10 px-4 py-2 font-mono text-xs text-led-red">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="break-all">{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}
