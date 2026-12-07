import { ExternalLink, Sparkles, X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { cn } from "@/lib/cn";
import { APP_VERSION, CHANGELOG } from "@/lib/changelog";

const REPO_CHANGELOG_URL = "https://github.com/kodi/strack/blob/main/CHANGELOG.md";

const SECTION_COLORS: Record<string, string> = {
  Added: "text-led-green",
  Changed: "text-led-cyan",
  Fixed: "text-led-amber",
  Removed: "text-led-red",
};

interface ChangelogModalProps {
  onClose: () => void;
}

export function ChangelogModal({ onClose }: ChangelogModalProps) {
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
      <div
        role="dialog"
        aria-label="What's new"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[3px] border border-track-seam bg-chassis shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-hairline border-t-2 border-t-led-green bg-panel px-4 py-2.5 font-mono">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Sparkles className="size-3.5 shrink-0 text-led-green" />
            <span className="font-bold tracking-widest text-bone">WHAT'S NEW</span>
            <span className="text-muted">/</span>
            <span className="text-muted">v{APP_VERSION}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-[11px] text-muted hover:text-bone"
            aria-label="Close what's new dialog"
          >
            <X className="size-3.5" />
            ESC
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 font-mono">
          {CHANGELOG.map((release, i) => (
            <section key={release.version}>
              <div className="mb-2 flex items-baseline gap-2 border-b border-hairline pb-1">
                <span
                  className={cn(
                    "text-sm font-bold tracking-wider",
                    i === 0 ? "text-led-green" : "text-bone",
                  )}
                >
                  v{release.version}
                </span>
                {release.date && <span className="text-[10px] text-muted">{release.date}</span>}
                {i === 0 && (
                  <span className="rounded border border-led-green/40 bg-led-green/10 px-1.5 text-[9px] tracking-wider text-led-green">
                    CURRENT
                  </span>
                )}
              </div>
              {release.notes.map((note) => (
                <p key={note} className="mb-2 text-[11px] leading-relaxed text-bone/90">
                  {renderInline(note)}
                </p>
              ))}
              {release.sections.map((section) => (
                <div key={section.title} className="mb-2.5 last:mb-0">
                  <div
                    className={cn(
                      "mb-1 text-[10px] font-semibold tracking-widest uppercase",
                      SECTION_COLORS[section.title] ?? "text-muted",
                    )}
                  >
                    {section.title}
                  </div>
                  <ul className="space-y-1">
                    {section.items.map((item) => (
                      <li
                        key={item}
                        className="relative pl-3.5 text-[11px] leading-relaxed text-bone/90 before:absolute before:left-0 before:text-muted before:content-['›']"
                      >
                        {renderInline(item)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>

        <div className="flex items-center justify-end border-t border-hairline bg-panel px-4 py-2 font-mono">
          <a
            href={REPO_CHANGELOG_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[10px] text-muted hover:text-led-cyan"
          >
            CHANGELOG.md on GitHub
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>
    </div>
  );
}

const INLINE_RE = /`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Renders the inline Markdown the changelog uses: `code`, **bold** and [links](url). */
function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(INLINE_RE)) {
    const index = match.index ?? 0;
    if (index > cursor) out.push(text.slice(cursor, index));
    const [, code, bold, linkText, href] = match;
    if (code !== undefined) {
      out.push(
        <code key={index} className="rounded bg-panel-raised px-1 text-led-cyan">
          {code}
        </code>,
      );
    } else if (bold !== undefined) {
      out.push(
        <strong key={index} className="font-semibold text-bone">
          {bold}
        </strong>,
      );
    } else if (linkText !== undefined && href !== undefined) {
      out.push(
        <a
          key={index}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-led-cyan underline decoration-led-cyan/40 underline-offset-2 hover:decoration-led-cyan"
        >
          {linkText}
        </a>,
      );
    }
    cursor = index + match[0].length;
  }
  if (cursor < text.length) out.push(text.slice(cursor));
  return out;
}
