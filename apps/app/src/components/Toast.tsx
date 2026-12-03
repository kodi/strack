import { AlertTriangle, Check, Info } from "lucide-react";
import { cn } from "@/lib/cn";

export type ToastTone = "ok" | "info" | "error";

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  text: string;
}

export function Toast({ toast, onDismiss }: { toast: ToastMessage | null; onDismiss: () => void }) {
  if (!toast) return null;
  const Icon = toast.tone === "error" ? AlertTriangle : toast.tone === "ok" ? Check : Info;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-12 z-[60] flex justify-center px-4">
      <button
        key={toast.id}
        type="button"
        role="status"
        onClick={onDismiss}
        className={cn(
          "pointer-events-auto flex max-w-lg cursor-pointer items-center gap-2 rounded border bg-panel-raised px-3 py-2 text-left font-mono text-[11px] shadow-2xl",
          toast.tone === "error" && "border-led-red/60 text-led-red",
          toast.tone === "ok" && "border-led-green/50 text-led-green",
          toast.tone === "info" && "border-led-cyan/50 text-led-cyan",
        )}
        title="Dismiss"
      >
        <Icon className="size-3.5 shrink-0" />
        <span className="text-bone">{toast.text}</span>
      </button>
    </div>
  );
}
