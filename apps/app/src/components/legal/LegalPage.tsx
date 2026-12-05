import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { cn } from "@/lib/cn";
import { LEGAL_EMAIL, LEGAL_PAGES, LEGAL_UPDATED, SOURCE_URL, X_HANDLE, X_URL } from "@/lib/legal";

interface LegalPageProps {
  title: string;
  /** Plain-language summary shown above the full text. */
  summary?: ReactNode;
  children: ReactNode;
}

/**
 * Shell for the static legal and credits pages: brand bar, page tabs, title, summary box and
 * readable body text. Loads nothing from the audio engine.
 */
export function LegalPage({ title, summary, children }: LegalPageProps) {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} · Strack`;
    window.scrollTo(0, 0);
    return () => {
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="min-h-screen bg-chassis text-bone">
      <header className="sticky top-0 z-10 border-b-2 border-track-seam bg-panel/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-2 font-mono">
          <Link to="/" className="group flex items-center gap-2" aria-label="Strack home">
            <span className="inline-block size-2.5 rounded-full bg-hairline ring-1 ring-muted/40 transition-all group-hover:bg-led-green group-hover:shadow-[0_0_10px_var(--color-led-green)]" />
            <span className="text-sm font-bold tracking-widest text-bone">STRACK</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1 text-[11px]" aria-label="Legal pages">
            {LEGAL_PAGES.map((page) => (
              <Link
                key={page.to}
                to={page.to}
                className="rounded border border-transparent px-2 py-1 text-muted transition-colors hover:text-bone"
                activeProps={{
                  className:
                    "border-led-cyan/50! bg-led-cyan/10 text-led-cyan! hover:text-led-cyan",
                }}
              >
                {page.label.toUpperCase()}
              </Link>
            ))}
            <Link
              to="/"
              className="ml-1 inline-flex items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-muted transition-colors hover:border-led-amber/50 hover:text-led-amber"
            >
              <ArrowLeft className="size-3" />
              OPEN STRACK
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8 pb-16">
        <h1 className="font-mono text-2xl font-bold tracking-wide text-bone">{title}</h1>
        <p className="mt-1 font-mono text-[11px] text-muted">Last updated {LEGAL_UPDATED}</p>

        {summary && (
          <aside className="mt-6 rounded-lg border border-hairline border-l-2 border-l-led-green bg-panel p-4">
            <div className="mb-2 font-mono text-[10px] font-semibold tracking-widest text-led-green">
              THE SHORT VERSION
            </div>
            <div className="space-y-2 text-[14px] leading-relaxed text-bone/90 [&_li]:relative [&_li]:pl-4 [&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:text-muted [&_li]:before:content-['›'] [&_ul]:space-y-1.5">
              {summary}
            </div>
          </aside>
        )}

        <div className="mt-8 space-y-8">{children}</div>
      </main>

      <footer className="border-t border-hairline bg-panel">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3 font-mono text-[10px] text-muted">
          <span>
            Questions? <Mail /> or <Ext href={X_URL}>@{X_HANDLE}</Ext> on X
          </span>
          <span>
            Open source (AGPL-3.0) · <Ext href={SOURCE_URL}>source code</Ext>
          </span>
        </div>
      </footer>
    </div>
  );
}

/** A numbered or named section with an anchor, so a policy clause can be linked directly. */
export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-16">
      <h2 className="mb-3 border-b border-hairline pb-1.5 font-mono text-sm font-bold tracking-wider text-bone">
        <a href={`#${id}`} className="hover:text-led-cyan">
          {title}
        </a>
      </h2>
      <div className="space-y-3 text-[14px] leading-relaxed text-bone/85 [&_a:not([class])]:text-led-cyan [&_a:not([class])]:underline [&_a:not([class])]:decoration-led-cyan/40 [&_a:not([class])]:underline-offset-2">
        {children}
      </div>
    </section>
  );
}

export function SubHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="pt-1 font-mono text-[11px] font-semibold tracking-widest text-muted uppercase">
      {children}
    </h3>
  );
}

export function List({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul
      className={cn(
        "space-y-1.5 [&>li]:relative [&>li]:pl-4 [&>li]:before:absolute [&>li]:before:left-0 [&>li]:before:text-muted [&>li]:before:content-['›']",
        className,
      )}
    >
      {children}
    </ul>
  );
}

const linkClass =
  "text-led-cyan underline decoration-led-cyan/40 underline-offset-2 hover:decoration-led-cyan";

/** External link, opened in a new tab. */
export function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={linkClass}>
      {children}
    </a>
  );
}

export function Mail({ subject }: { subject?: string }) {
  const href = `mailto:${LEGAL_EMAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`;
  return (
    <a href={href} className={linkClass}>
      {LEGAL_EMAIL}
    </a>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-panel-raised px-1 font-mono text-[12px] text-led-cyan">
      {children}
    </code>
  );
}

/** Label/value rows for "what we store" style tables. */
export function DataTable({ rows }: { rows: { what: ReactNode; detail: ReactNode }[] }) {
  return (
    <div className="overflow-hidden rounded border border-hairline">
      <table className="w-full text-left text-[13px]">
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-hairline last:border-b-0 even:bg-panel/60">
              <th
                scope="row"
                className="w-1/3 bg-panel px-3 py-2 align-top font-mono text-[11px] font-semibold text-bone"
              >
                {row.what}
              </th>
              <td className="px-3 py-2 align-top text-bone/85">{row.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
