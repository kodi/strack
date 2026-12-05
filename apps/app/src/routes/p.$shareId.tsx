import type { SongDocument } from "@strack/schema";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Copy, Loader2, Pencil, Play, Square, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { strackEngine, type EngineSnapshot } from "@/engine/strackEngine";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { authClient } from "@/lib/auth";
import { getSharedSong } from "@/lib/cloudApi";
import { cn } from "@/lib/cn";
import { forkSong, listSongs, saveSong, setCurrentSongId } from "@/lib/songLibrary";

export const Route = createFileRoute("/p/$shareId")({
  component: SharedSongPage,
});

/**
 * A song shared by short link: play it here, then save a copy to edit. Opening the link never
 * writes to the visitor's library by itself.
 */
function SharedSongPage() {
  const { shareId } = Route.useParams();
  const navigate = useNavigate();
  const { data: session } = authClient.useSession();
  const shared = useQuery({
    queryKey: ["shared-song", shareId],
    queryFn: () => getSharedSong(shareId),
    retry: false,
    staleTime: 60_000,
  });

  const [doc, setDoc] = useState<SongDocument | null>(null);
  const [engine, setEngine] = useState<EngineSnapshot>(() => strackEngine.getSnapshot());
  const [error, setError] = useState<string | null>(null);

  const result = shared.data;
  const data = result?.ok ? result.data : null;

  useEffect(() => {
    if (!data) return;
    document.title = `${data.song.title} · Strack`;
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex";
    document.head.appendChild(robots);
    setDoc(data.doc);
    strackEngine.loadSong(data.doc);
    return () => {
      robots.remove();
      document.title = "Strack";
    };
  }, [data]);

  useEffect(() => {
    const unsubSnap = strackEngine.subscribe(setEngine);
    const unsubCommit = strackEngine.onSceneCommit((commits) => {
      setDoc((prev) =>
        prev
          ? {
              ...prev,
              channels: prev.channels.map((ch) => {
                const match = commits.find((c) => c.channelId === ch.id);
                return match ? { ...ch, activeSceneId: match.sceneId } : ch;
              }),
            }
          : prev,
      );
    });
    return () => {
      unsubSnap();
      unsubCommit();
      strackEngine.stop();
    };
  }, []);

  const togglePlay = async () => {
    if (!doc) return;
    if (!strackEngine.getSnapshot().playing && doc.mixerCode.trim()) {
      await strackEngine.evaluateMixer(doc);
    }
    await strackEngine.togglePlay(doc);
  };

  const launchScene = async (sceneId: string) => {
    if (!doc) return;
    const { immediate } = await strackEngine.launchSceneRow(doc, sceneId);
    if (immediate) {
      setDoc({ ...doc, channels: doc.channels.map((ch) => ({ ...ch, activeSceneId: sceneId })) });
    }
  };

  /** Owner: their own linked copy in this browser, if there is one. */
  const ownLocalId =
    data?.mine && session?.user.id
      ? (listSongs().find((e) => e.cloud?.id === shareId && e.cloud.ownerId === session.user.id)
          ?.id ?? null)
      : null;

  const openInEditor = () => {
    if (!data) return;
    setError(null);
    try {
      if (ownLocalId) {
        setCurrentSongId(ownLocalId);
      } else if (data.mine && session?.user.id) {
        // The owner on a new device: bring the song in still linked to its cloud copy
        const local = forkSong(data.doc);
        saveSong(local, {
          folderId: null,
          cloud: {
            id: data.song.id,
            ownerId: session.user.id,
            revision: data.song.revision,
            visibility: data.song.visibility,
            dirty: false,
          },
        });
        setCurrentSongId(local.id);
      } else {
        const copy = forkSong(data.doc);
        saveSong(copy, { folderId: null });
        setCurrentSongId(copy.id);
      }
    } catch {
      setError("Couldn't save it in this browser: storage is full or turned off.");
      return;
    }
    strackEngine.stop();
    void navigate({ to: "/" });
  };

  const activeSceneId = doc?.channels[0]?.activeSceneId ?? doc?.scenes[0]?.id ?? null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-chassis p-4 font-mono text-bone">
      <div className="w-full max-w-md rounded-lg border border-hairline border-t-2 border-t-led-cyan bg-panel shadow-2xl">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
          <Link
            to="/"
            className="text-[11px] font-bold tracking-[0.3em] text-led-amber hover:text-bone"
          >
            STRACK
          </Link>
          <span className="text-[10px] tracking-widest text-muted">SHARED SONG</span>
        </div>

        <div className="p-4">
          {shared.isPending ? (
            <p className="flex items-center gap-2 text-[11px] text-muted">
              <Loader2 className="size-3.5 animate-spin" />
              Loading…
            </p>
          ) : !data ? (
            <div className="space-y-3">
              <p className="text-[12px] text-bone">
                {result && !result.ok && result.kind === "offline"
                  ? "Can't reach the server right now. Try again in a moment."
                  : "This song isn't shared, or the link is wrong."}
              </p>
              <Link
                to="/"
                className="inline-flex h-8 items-center rounded border border-hairline bg-panel-raised px-3 text-[11px] text-muted hover:text-bone"
              >
                OPEN STRACK
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <h1 className="text-lg font-bold tracking-wide break-words text-bone">
                  {data.song.title}
                </h1>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
                  {data.owner.image ? (
                    <img
                      src={data.owner.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="size-4 rounded-xs ring-1 ring-hairline"
                    />
                  ) : (
                    <UserRound className="size-3.5" />
                  )}
                  <span>
                    by {data.mine ? "you" : data.owner.name} ·{" "}
                    {new Date(data.song.updatedAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="mt-2 flex gap-3 text-[10px] text-muted tabular-nums">
                  <span>{Math.round(data.doc.bpm)} BPM</span>
                  <span>{data.doc.channels.length} CH</span>
                  <span>{data.doc.scenes.length} SCENES</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void togglePlay()}
                disabled={!doc}
                className={cn(
                  "inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded border text-[12px] font-bold tracking-widest transition-colors",
                  engine.playing
                    ? "border-led-red/60 bg-led-red/15 text-led-red hover:bg-led-red/25"
                    : "border-led-green/60 bg-led-green/15 text-led-green hover:bg-led-green/25",
                )}
              >
                {engine.loadingSamples ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : engine.playing ? (
                  <Square className="size-4" />
                ) : (
                  <Play className="size-4" />
                )}
                {engine.playing ? "STOP" : engine.loadingSamples ? "LOADING SOUNDS…" : "PLAY"}
              </button>

              {doc && doc.scenes.length > 1 && (
                <div>
                  <div className="mb-1 text-[9px] font-semibold tracking-widest text-muted">
                    SCENES
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {doc.scenes.map((scene) => (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => void launchScene(scene.id)}
                        className={cn(
                          "cursor-pointer rounded-xs border px-2 py-1 text-[10px] transition-colors",
                          scene.id === activeSceneId
                            ? "border-led-cyan/60 bg-led-cyan/15 text-led-cyan"
                            : "border-hairline bg-chassis text-muted hover:text-bone",
                        )}
                      >
                        {scene.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-t border-hairline pt-3">
                <button
                  type="button"
                  onClick={openInEditor}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded border border-led-cyan/50 bg-led-cyan/10 text-[11px] font-semibold text-led-cyan transition-colors hover:bg-led-cyan/20"
                >
                  {data.mine ? <Pencil className="size-3.5" /> : <Copy className="size-3.5" />}
                  {data.mine ? "OPEN IN EDITOR" : "SAVE A COPY & EDIT"}
                </button>
                <p className="mt-1.5 text-[10px] leading-snug text-muted">
                  {data.mine
                    ? "Your song. Edits sync back to this link."
                    : "Adds your own copy to your songs in this browser. No account needed."}
                </p>
                {error && <p className="mt-1.5 text-[10px] text-led-red">{error}</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      <p className="mt-4 text-[10px] text-muted">
        Powered by{" "}
        <a
          href="https://strudel.cc/"
          target="_blank"
          rel="noreferrer"
          className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-amber"
        >
          Strudel
        </a>{" "}
        (AGPL-3.0) ·{" "}
        <a
          href="https://github.com/kodi/strack"
          target="_blank"
          rel="noreferrer"
          className="text-bone underline decoration-hairline underline-offset-2 hover:text-led-amber"
        >
          github.com/kodi/strack
        </a>
      </p>
      <div className="mt-1.5 text-[10px] text-muted">
        <LegalLinks />
      </div>
    </div>
  );
}
