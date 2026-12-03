import { Copy, Download, FilePlus2, Music2, Trash2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DEMO_SONGS } from "@/data/demoSongs";
import { cn } from "@/lib/cn";
import type { LibraryEntry } from "@/lib/songLibrary";
import { SONG_FILE_EXTENSION } from "@/lib/songTransfer";

function timeAgo(ts: number, now: number): string {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(ts).toLocaleDateString();
}

interface LibraryDrawerProps {
  open: boolean;
  onClose: () => void;
  entries: LibraryEntry[];
  currentId: string;
  onOpenSong: (id: string) => void;
  onNewSong: () => void;
  onDuplicateSong: (id: string) => void;
  onDeleteSong: (id: string) => void;
  onExportSong: (id: string) => void;
  onImportFile: (file: File) => void;
  onLoadDemo: (key: string) => void;
}

export function LibraryDrawer({
  open,
  onClose,
  entries,
  currentId,
  onOpenSong,
  onNewSong,
  onDuplicateSong,
  onDeleteSong,
  onExportSong,
  onImportFile,
  onLoadDemo,
}: LibraryDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) {
      setConfirmDeleteId(null);
      return;
    }
    setNow(Date.now());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="bevel-panel flex h-full w-full max-w-sm flex-col border-r-2 border-track-seam bg-panel shadow-2xl"
        aria-label="Song library"
      >
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5 font-mono">
          <div className="flex items-center gap-2">
            <Music2 className="size-3.5 text-led-amber" />
            <span className="text-xs font-bold tracking-widest text-bone">SONG LIBRARY</span>
            <span className="rounded-xs bg-chassis px-1 py-0.5 text-[9px] text-led-green">
              LOCAL
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-[10px] text-muted hover:text-bone"
            aria-label="Close song library"
          >
            <X className="size-3" />
            ESC
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-b border-hairline px-4 py-2.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={onNewSong}
            className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded border border-led-green/40 bg-led-green/10 font-semibold text-led-green hover:bg-led-green/20"
          >
            <FilePlus2 className="size-3.5" />
            NEW SONG
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded border border-hairline bg-panel-raised text-muted hover:border-muted/60 hover:text-bone"
            title={`Import a ${SONG_FILE_EXTENSION} file`}
          >
            <Upload className="size-3.5" />
            IMPORT FILE
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={`${SONG_FILE_EXTENSION},.json,application/json`}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onImportFile(file);
            }}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <section className="px-4 pt-3 pb-2">
            <h2 className="mb-1.5 font-mono text-[10px] font-semibold tracking-widest text-muted">
              MY SONGS · {entries.length}
            </h2>
            {entries.length === 0 && (
              <p className="font-mono text-[11px] text-muted">No saved songs yet.</p>
            )}
            <ul className="space-y-1">
              {entries.map((entry) => {
                const isCurrent = entry.id === currentId;
                const confirming = confirmDeleteId === entry.id;
                return (
                  <li
                    key={entry.id}
                    className={cn(
                      "group flex items-stretch rounded border font-mono transition-colors",
                      isCurrent
                        ? "border-led-cyan/40 bg-led-cyan/5"
                        : "border-hairline bg-chassis hover:border-muted/40",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSong(entry.id)}
                      className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 px-2.5 py-1.5 text-left"
                      title={isCurrent ? "Currently open" : `Open ${entry.title}`}
                    >
                      <span className="flex w-full items-center gap-1.5">
                        {isCurrent && (
                          <span className="size-1.5 shrink-0 rounded-full bg-led-cyan shadow-[0_0_6px_var(--color-led-cyan)]" />
                        )}
                        <span className="truncate text-[11px] font-semibold text-bone">
                          {entry.title}
                        </span>
                      </span>
                      <span className="text-[9px] text-muted tabular-nums">
                        {entry.bpm} BPM · {entry.channels} CH · {entry.scenes} SC ·{" "}
                        {timeAgo(entry.updatedAt, now)}
                      </span>
                    </button>
                    <div className="flex items-center gap-0.5 pr-1.5">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteSong(entry.id);
                            }}
                            className="cursor-pointer rounded-xs border border-led-red/60 bg-led-red/15 px-1.5 py-0.5 text-[9px] font-bold text-led-red hover:bg-led-red/25"
                          >
                            DELETE
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer rounded-xs px-1 py-0.5 text-[9px] text-muted hover:text-bone"
                          >
                            KEEP
                          </button>
                        </>
                      ) : (
                        <>
                          <IconButton
                            label={`Duplicate ${entry.title}`}
                            onClick={() => onDuplicateSong(entry.id)}
                          >
                            <Copy className="size-3" />
                          </IconButton>
                          <IconButton
                            label={`Download ${entry.title} as ${SONG_FILE_EXTENSION}`}
                            onClick={() => onExportSong(entry.id)}
                          >
                            <Download className="size-3" />
                          </IconButton>
                          <IconButton
                            label={`Delete ${entry.title}`}
                            onClick={() => setConfirmDeleteId(entry.id)}
                            danger
                          >
                            <Trash2 className="size-3" />
                          </IconButton>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="border-t border-hairline px-4 pt-3 pb-4">
            <h2 className="mb-1.5 font-mono text-[10px] font-semibold tracking-widest text-muted">
              DEMO SONGS
            </h2>
            <ul className="space-y-1.5">
              {DEMO_SONGS.map((demo) => (
                <li key={demo.key}>
                  <button
                    type="button"
                    onClick={() => onLoadDemo(demo.key)}
                    className="group w-full cursor-pointer rounded border border-hairline bg-panel-raised px-2.5 py-2 text-left font-mono transition-colors hover:border-led-amber/50"
                    title={`Add a copy of ${demo.title} to your library and open it`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-bone group-hover:text-led-amber">
                        {demo.title}
                      </span>
                      <span className="rounded-xs bg-chassis px-1 py-0.5 text-[8px] tracking-wider text-led-amber">
                        {demo.style}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted">
                      {demo.blurb}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 font-mono text-[9px] leading-snug text-muted/80">
              Opening a demo adds your own copy to the library. Songs are saved in this browser
              automatically.
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  danger = false,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex size-6 cursor-pointer items-center justify-center rounded-xs text-muted/70 transition-colors",
        danger ? "hover:bg-led-red/10 hover:text-led-red" : "hover:bg-panel-raised hover:text-bone",
      )}
    >
      {children}
    </button>
  );
}
