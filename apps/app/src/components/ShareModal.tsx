import type { SongDocument } from "@strack/schema";
import {
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Link2,
  Lock,
  Share2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { shareUrlFor } from "@/lib/cloudApi";
import { cn } from "@/lib/cn";
import type { CloudLink } from "@/lib/songLibrary";
import {
  buildShareUrl,
  copyToClipboard,
  downloadSongFile,
  downloadTextFile,
  SONG_FILE_EXTENSION,
  songFileName,
} from "@/lib/songTransfer";
import { songToStrudelCode, strudelReplUrl } from "@/lib/strudelExport";

/** Above this, some chat apps and URL shorteners start truncating links. */
const LONG_LINK_CHARS = 8000;

/** Short `/p/:id` links; present only when the server offers accounts. */
export interface ShareCloudProps {
  signedIn: boolean;
  /** This song's cloud copy owned by the signed-in account, if any. */
  link: CloudLink | null;
  onCreateLink: () => Promise<boolean>;
  onMakePrivate: () => Promise<boolean>;
}

interface ShareModalProps {
  song: SongDocument;
  cloud: ShareCloudProps | null;
  onClose: () => void;
}

export function ShareModal({ song, cloud, onClose }: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState<"link" | "code" | "short" | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const strudelCode = useMemo(() => songToStrudelCode(song), [song]);
  const replUrl = useMemo(() => strudelReplUrl(strudelCode), [strudelCode]);

  useEffect(() => {
    let cancelled = false;
    void buildShareUrl(song).then((url) => {
      if (!cancelled) setShareUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [song]);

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

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async (what: "link" | "code" | "short", text: string) => {
    const ok = await copyToClipboard(text);
    setCopyFailed(!ok);
    if (ok) setCopied(what);
  };

  const codeFileName = songFileName(song).replace(SONG_FILE_EXTENSION, ".strudel.js");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-label="Share and export"
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-hairline bg-chassis shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-hairline border-t-2 border-t-led-cyan bg-panel px-4 py-2.5 font-mono">
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <Share2 className="size-3.5 shrink-0 text-led-cyan" />
            <span className="font-bold tracking-widest text-bone">SHARE & EXPORT</span>
            <span className="text-muted">/</span>
            <span className="truncate text-muted">{song.title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-hairline bg-panel-raised px-2 py-1 text-[11px] text-muted hover:text-bone"
            aria-label="Close share dialog"
          >
            <X className="size-3.5" />
            ESC
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 font-mono">
          {/* Short cloud link (/p/:id) */}
          {cloud && (
            <section>
              <SectionTitle icon={<Cloud className="size-3" />} title="SHORT LINK" />
              {!cloud.signedIn ? (
                <p className="text-[10px] leading-snug text-muted">
                  Sign in (top right) for a short link like{" "}
                  <span className="text-bone">strack.fm/p/…</span> that follows your later edits.
                  The link below works without an account.
                </p>
              ) : cloud.link && cloud.link.visibility !== "private" ? (
                <>
                  <div className="flex gap-1.5">
                    <input
                      readOnly
                      value={shareUrlFor(cloud.link.id)}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Short link"
                      className="min-w-0 flex-1 rounded border border-hairline bg-[#06080b] px-2 py-1.5 text-[11px] text-led-cyan focus:border-led-cyan/60 focus:outline-none"
                    />
                    <ActionButton
                      onClick={() => cloud.link && void copy("short", shareUrlFor(cloud.link.id))}
                      primary
                    >
                      {copied === "short" ? (
                        <Check className="size-3.5" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                      {copied === "short" ? "COPIED" : "COPY LINK"}
                    </ActionButton>
                    <ActionButton
                      disabled={cloudBusy}
                      onClick={() => {
                        setCloudBusy(true);
                        void cloud.onMakePrivate().finally(() => setCloudBusy(false));
                      }}
                    >
                      <Lock className="size-3.5" />
                      MAKE PRIVATE
                    </ActionButton>
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug text-muted">
                    Anyone with the link can play it and save their own copy. Your later edits show
                    up there too. MAKE PRIVATE turns the link off and keeps the cloud copy.
                  </p>
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <ActionButton
                    primary
                    disabled={cloudBusy}
                    onClick={() => {
                      setCloudBusy(true);
                      void cloud.onCreateLink().finally(() => setCloudBusy(false));
                    }}
                  >
                    <Link2 className="size-3.5" />
                    {cloudBusy ? "CREATING…" : "CREATE SHORT LINK"}
                  </ActionButton>
                  <span className="text-[10px] leading-snug text-muted">
                    Saves the song to the cloud and makes a link that follows your later edits.
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Share link */}
          <section>
            <SectionTitle icon={<Link2 className="size-3" />} title="SHARE LINK" />
            <div className="flex gap-1.5">
              <input
                readOnly
                value={shareUrl ?? "Building link…"}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Share link"
                className="min-w-0 flex-1 rounded border border-hairline bg-[#06080b] px-2 py-1.5 text-[11px] text-led-cyan focus:border-led-cyan/60 focus:outline-none"
              />
              <ActionButton
                onClick={() => shareUrl && void copy("link", shareUrl)}
                disabled={!shareUrl}
                primary
              >
                {copied === "link" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied === "link" ? "COPIED" : "COPY LINK"}
              </ActionButton>
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-muted">
              The whole song is packed into the link itself, after the #. Nothing is uploaded.
              Opening the link adds a copy to the other person's library.
              {shareUrl && (
                <span className={cn(shareUrl.length > LONG_LINK_CHARS && "text-led-amber")}>
                  {" "}
                  {shareUrl.length.toLocaleString()} characters
                  {shareUrl.length > LONG_LINK_CHARS &&
                    ". Long links can get cut off in some chat apps; send the file instead"}
                  .
                </span>
              )}
            </p>
          </section>

          {/* Song file */}
          <section>
            <SectionTitle icon={<FileJson className="size-3" />} title="SONG FILE" />
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton onClick={() => downloadSongFile(song)}>
                <Download className="size-3.5" />
                DOWNLOAD {SONG_FILE_EXTENSION}
              </ActionButton>
              <span className="text-[10px] text-muted">
                Backup or send it. Open it again from SONGS → IMPORT FILE.
              </span>
            </div>
          </section>

          {/* Strudel code */}
          <section>
            <SectionTitle icon={<ExternalLink className="size-3" />} title="STRUDEL CODE" />
            <p className="mb-1.5 text-[10px] leading-snug text-muted">
              Plain Strudel code for strudel.cc: one labeled block per channel, every scene kept,
              mixer settings appended.
            </p>
            <pre className="max-h-64 overflow-auto rounded border border-hairline bg-[#06080b] p-2.5 text-[10.5px] leading-relaxed text-bone/90">
              {strudelCode}
            </pre>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <ActionButton onClick={() => void copy("code", strudelCode)} primary>
                {copied === "code" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied === "code" ? "COPIED" : "COPY CODE"}
              </ActionButton>
              <ActionButton
                onClick={() => downloadTextFile(codeFileName, strudelCode, "text/javascript")}
              >
                <Download className="size-3.5" />
                DOWNLOAD .js
              </ActionButton>
              <a
                href={replUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded border border-hairline bg-panel-raised px-3 text-[11px] text-muted transition-colors hover:border-led-amber/50 hover:text-led-amber"
              >
                <ExternalLink className="size-3.5" />
                OPEN IN STRUDEL.CC
              </a>
            </div>
          </section>

          {copyFailed && (
            <p className="text-[10px] text-led-red">
              The browser blocked clipboard access. Select the text and copy it by hand.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <h2 className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-widest text-muted">
      {icon}
      {title}
    </h2>
  );
}

function ActionButton({
  onClick,
  disabled = false,
  primary = false,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded border px-3 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        primary
          ? "border-led-cyan/50 bg-led-cyan/10 text-led-cyan hover:bg-led-cyan/20"
          : "border-hairline bg-panel-raised text-muted hover:border-muted/60 hover:text-bone",
      )}
    >
      {children}
    </button>
  );
}
