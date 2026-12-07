import { cn } from "@/lib/cn";

interface KbdProps {
  keys: readonly string[];
  tone?: "default" | "amber" | "green";
  className?: string;
}

/**
 * Renders keyboard shortcut keycaps in system sans (SF Pro / Inter) so macOS modifier glyphs
 * (⌘, ⌥, ⇧, ↵, ↑, ↓) render at full cap-height with crisp hinting instead of tiny monospace fallbacks.
 */
export function Kbd({ keys, tone = "default", className }: KbdProps) {
  return (
    <span className={cn("inline-flex items-center gap-[3px] font-sans align-middle", className)}>
      {keys.map((key, idx) => (
        <kbd
          key={`${key}-${idx}`}
          className={cn(
            "inline-flex min-w-[18px] items-center justify-center rounded-[2px] border px-1 py-[2px] font-sans text-[11px] leading-none font-medium tracking-normal shadow-[inset_0_1px_0_var(--color-bevel-hi)]",
            tone === "amber" && "border-led-amber/40 bg-led-amber/12 text-led-amber",
            tone === "green" && "border-led-green/40 bg-led-green/12 text-led-green",
            tone === "default" && "border-hairline bg-panel-raised text-bone",
          )}
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}
