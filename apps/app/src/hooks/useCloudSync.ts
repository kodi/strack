import type { CloudSongMeta, CloudWritableVisibility, SongDocument } from "@strack/schema";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToastTone } from "@/components/Toast";
import {
  createCloudSong,
  deleteCloudSong,
  getCloudSong,
  listCloudSongs,
  setCloudVisibility,
  updateCloudSong,
  type CloudFailure,
} from "@/lib/cloudApi";
import {
  copyTitle,
  forkSong,
  getSongEntry,
  listSongs,
  loadSong,
  newSongId,
  saveSong,
  updateCloudLink,
  type CloudLink,
  type LibraryEntry,
} from "@/lib/songLibrary";

/**
 * Per-song cloud sync. `localStorage` stays the source of truth: a song marked CLOUD gets a
 * server copy, and its local saves are pushed a moment later. Nothing here blocks playing,
 * editing or saving locally; when the server is unreachable songs just wait as "pending".
 *
 * Conflicts: every push carries the revision it started from. If another device pushed in
 * between, the server answers 409 and the song waits for the user to pick a version.
 */

/** Pause after the last local save before pushing, so a burst of edits is one request. */
const PUSH_DELAY_MS = 2000;

export type SongCloudState =
  /** Server copy matches this browser. */
  | "synced"
  /** Local edits waiting to be pushed. */
  | "pending"
  | "syncing"
  /** Both this browser and another device changed it: the user picks a version. */
  | "conflict"
  /** The cloud has a newer version that wasn't loaded (the song was open and busy). */
  | "behind"
  /** Couldn't reach the server; retried later. */
  | "offline"
  /** Linked, but nobody is signed in here. */
  | "signed-out"
  /** Linked to a different account than the one signed in. */
  | "other-account";

export type CloudSummary = "local" | "signed-out" | "synced" | "syncing" | "offline" | "attention";

type Transient = "syncing" | "conflict" | "behind" | "offline";

interface CloudSyncOptions {
  /** The server offers accounts. */
  enabled: boolean;
  userId: string | null;
  library: LibraryEntry[];
  currentSongId: string;
  refreshLibrary: () => void;
  /** Flush the open song's pending autosave so storage holds its latest state. */
  flushOpenSong: () => void;
  /** True when the open song can be swapped without losing edits or cutting playback. */
  canReplaceOpenSong: () => boolean;
  /** Puts a newer version of the open song into the workspace (already saved locally). */
  replaceOpenSong: (doc: SongDocument) => void;
  showToast: (tone: ToastTone, text: string) => void;
}

export interface CloudSync {
  enabled: boolean;
  signedIn: boolean;
  summary: CloudSummary;
  /** Cloud songs of the signed-in account that are not in this browser yet. */
  remoteOnly: CloudSongMeta[];
  stateOf: (entry: LibraryEntry) => SongCloudState | null;
  /** Creates the cloud copy (or changes its visibility when it exists). */
  enable: (localId: string, visibility?: CloudWritableVisibility) => Promise<CloudLink | null>;
  /** Deletes the cloud copy; the song stays in this browser. */
  disable: (localId: string) => Promise<boolean>;
  setVisibility: (localId: string, visibility: CloudWritableVisibility) => Promise<boolean>;
  /** Call after every local save of a song. */
  notifySaved: (localId: string) => void;
  /** Conflict: overwrite the cloud with this browser's version. */
  keepLocal: (localId: string) => Promise<void>;
  /** Conflict or behind: load the cloud version (local edits are kept as a copy first). */
  takeCloud: (localId: string) => Promise<void>;
  /** Downloads a cloud-only song into this browser and returns it (to open). */
  download: (cloudId: string) => Promise<SongDocument | null>;
  /** The local song is being deleted: delete its cloud copy too. */
  forget: (entry: LibraryEntry) => void;
}

function failureText(failure: CloudFailure): string {
  switch (failure.kind) {
    case "offline":
      return "Can't reach the server right now. Your songs are safe in this browser.";
    case "signed-out":
      return "Your session ended. Sign in again to sync.";
    case "not-found":
      return "That song isn't in the cloud anymore.";
    case "conflict":
      return "The cloud copy changed on another device.";
    case "rejected":
      return failure.message;
  }
}

export function useCloudSync(options: CloudSyncOptions): CloudSync {
  const { enabled, userId, library } = options;
  const optsRef = useRef(options);
  optsRef.current = options;

  const queryClient = useQueryClient();
  const listKey = useMemo(() => ["cloud-songs", userId] as const, [userId]);
  const remote = useQuery({
    queryKey: listKey,
    queryFn: async () => {
      const result = await listCloudSongs();
      if (!result.ok) throw new Error(result.kind);
      return result.data;
    },
    enabled: enabled && userId !== null,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const [transient, setTransient] = useState<Record<string, Transient>>({});
  const transientRef = useRef(transient);
  transientRef.current = transient;
  const conflictsRef = useRef(new Map<string, CloudSongMeta>());
  const timersRef = useRef(new Map<string, number>());
  const busyRef = useRef(new Set<string>());

  const setState = useCallback((localId: string, state: Transient | null) => {
    setTransient((prev) => {
      if ((prev[localId] ?? null) === state) return prev;
      const next = { ...prev };
      if (state) next[localId] = state;
      else delete next[localId];
      return next;
    });
  }, []);

  // A different account (or none): forget per-song state from the previous one
  useEffect(() => {
    setTransient({});
    conflictsRef.current.clear();
    for (const t of timersRef.current.values()) window.clearTimeout(t);
    timersRef.current.clear();
  }, [userId]);

  const patchRemoteCache = useCallback(
    (update: (songs: CloudSongMeta[]) => CloudSongMeta[]) => {
      queryClient.setQueryData<CloudSongMeta[]>(listKey, (old) => (old ? update(old) : old));
    },
    [listKey, queryClient],
  );

  const ownedLink = (entry: LibraryEntry | null): CloudLink | null => {
    const uid = optsRef.current.userId;
    return entry?.cloud && uid && entry.cloud.ownerId === uid ? entry.cloud : null;
  };

  /** The cloud copy is gone (deleted on another device): keep the song here, unlinked. */
  const unlink = useCallback(
    (localId: string, cloudId: string, announce: boolean) => {
      const entry = updateCloudLink(localId, (link) => (link?.id === cloudId ? null : link));
      setState(localId, null);
      conflictsRef.current.delete(localId);
      optsRef.current.refreshLibrary();
      if (announce && entry) {
        optsRef.current.showToast(
          "info",
          `“${entry.title}” was removed from the cloud elsewhere. It stays in this browser.`,
        );
      }
    },
    [setState],
  );

  const handleFailure = useCallback(
    (localId: string, cloudId: string, failure: CloudFailure, quiet = false) => {
      if (failure.kind === "conflict") {
        conflictsRef.current.set(localId, failure.current);
        setState(localId, "conflict");
        return;
      }
      if (failure.kind === "not-found") {
        unlink(localId, cloudId, true);
        return;
      }
      setState(localId, "offline");
      if (!quiet || failure.kind === "rejected") {
        optsRef.current.showToast("error", failureText(failure));
      }
    },
    [setState, unlink],
  );

  const push = useCallback(
    async (localId: string): Promise<void> => {
      if (busyRef.current.has(localId)) {
        // Another request for this song is running: try again once it is done
        schedulePushRef.current(localId);
        return;
      }
      const link = ownedLink(getSongEntry(localId));
      if (!link?.dirty || transientRef.current[localId] === "conflict") return;
      const doc = loadSong(localId);
      if (!doc) return;
      const sent = JSON.stringify(doc);

      busyRef.current.add(localId);
      setState(localId, "syncing");
      const result = await updateCloudSong(link.id, doc, link.revision);
      busyRef.current.delete(localId);

      if (!result.ok) {
        handleFailure(localId, link.id, result, true);
        return;
      }
      const meta = result.data;
      const after = updateCloudLink(localId, (current) =>
        current?.id === link.id
          ? {
              ...current,
              revision: meta.revision,
              visibility: meta.visibility,
              // Edits made while the request was out stay dirty and go next
              dirty: JSON.stringify(loadSong(localId)) !== sent,
            }
          : current,
      );
      patchRemoteCache((songs) => songs.map((s) => (s.id === meta.id ? meta : s)));
      setState(localId, null);
      optsRef.current.refreshLibrary();
      if (after?.cloud?.dirty) schedulePushRef.current(localId);
    },
    [handleFailure, patchRemoteCache, setState],
  );

  const schedulePush = useCallback(
    (localId: string, delay = PUSH_DELAY_MS) => {
      const timers = timersRef.current;
      const existing = timers.get(localId);
      if (existing !== undefined) window.clearTimeout(existing);
      timers.set(
        localId,
        window.setTimeout(() => {
          timers.delete(localId);
          void push(localId);
        }, delay),
      );
    },
    [push],
  );
  const schedulePushRef = useRef(schedulePush);
  schedulePushRef.current = schedulePush;

  /**
   * Writes the cloud version over the local song. For the open song this happens only when
   * it can be swapped right now (or `force`), so a newer cloud copy never gets overwritten by
   * stale workspace state.
   */
  const pull = useCallback(
    async (localId: string, cloudId: string, force: boolean): Promise<boolean> => {
      if (busyRef.current.has(localId)) return false;
      busyRef.current.add(localId);
      setState(localId, "syncing");
      const result = await getCloudSong(cloudId);
      busyRef.current.delete(localId);
      if (!result.ok) {
        handleFailure(localId, cloudId, result, true);
        return false;
      }

      const opts = optsRef.current;
      const entry = getSongEntry(localId);
      const link = ownedLink(entry);
      if (!entry || link?.id !== cloudId) {
        setState(localId, null);
        return false;
      }
      if (link.dirty && !force) {
        // Edited here while downloading: both sides changed
        conflictsRef.current.set(localId, result.data.song);
        setState(localId, "conflict");
        return false;
      }
      const isOpen = localId === opts.currentSongId;
      if (isOpen && !force && !opts.canReplaceOpenSong()) {
        setState(localId, "behind");
        return false;
      }

      const doc: SongDocument = { ...result.data.doc, id: localId };
      try {
        saveSong(doc, {
          cloud: {
            ...link,
            revision: result.data.song.revision,
            visibility: result.data.song.visibility,
            dirty: false,
          },
        });
      } catch {
        setState(localId, "offline");
        opts.showToast("error", "Couldn't save the cloud version: browser storage is full.");
        return false;
      }
      conflictsRef.current.delete(localId);
      setState(localId, null);
      opts.refreshLibrary();
      if (isOpen) opts.replaceOpenSong(doc);
      return true;
    },
    [handleFailure, setState],
  );

  // --- Reconcile with the server list (on sign-in, focus, and after it changes) ------------
  const reconcile = useCallback(
    (songs: CloudSongMeta[]) => {
      const uid = optsRef.current.userId;
      if (!uid) return;
      const byId = new Map(songs.map((s) => [s.id, s]));
      for (const entry of listSongs()) {
        const link = ownedLink(entry);
        if (!link || busyRef.current.has(entry.id)) continue;
        const server = byId.get(link.id);
        if (!server) {
          // Missing from the list: confirm before unlinking (the list may predate a create)
          void getCloudSong(link.id).then((r) => {
            if (!r.ok && r.kind === "not-found") unlink(entry.id, link.id, true);
          });
          continue;
        }
        if (server.revision > link.revision) {
          if (link.dirty) {
            conflictsRef.current.set(entry.id, server);
            setState(entry.id, "conflict");
          } else {
            void pull(entry.id, link.id, false);
          }
          continue;
        }
        if (link.dirty) {
          if (transientRef.current[entry.id] !== "conflict") schedulePush(entry.id, 0);
          continue;
        }
        if (server.visibility !== link.visibility) {
          updateCloudLink(entry.id, (l) => (l ? { ...l, visibility: server.visibility } : l));
          optsRef.current.refreshLibrary();
        }
        if (transientRef.current[entry.id] === "offline") setState(entry.id, null);
      }
    },
    [pull, schedulePush, setState, unlink],
  );

  useEffect(() => {
    if (remote.data) reconcile(remote.data);
  }, [reconcile, remote.data]);

  // Back online: push whatever waited
  useEffect(() => {
    if (!enabled || !userId) return;
    const onOnline = () => void remote.refetch();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [enabled, remote, userId]);

  // --- Actions -----------------------------------------------------------------------------
  const notifySaved = useCallback(
    (localId: string) => {
      const link = ownedLink(getSongEntry(localId));
      if (!link?.dirty || transientRef.current[localId] === "conflict") return;
      schedulePush(localId);
    },
    [schedulePush],
  );

  const setVisibility = useCallback(
    async (localId: string, visibility: CloudWritableVisibility): Promise<boolean> => {
      const link = ownedLink(getSongEntry(localId));
      if (!link) return false;
      const result = await setCloudVisibility(link.id, visibility);
      if (!result.ok) {
        handleFailure(localId, link.id, result);
        return false;
      }
      updateCloudLink(localId, (l) =>
        l?.id === link.id ? { ...l, visibility: result.data.visibility } : l,
      );
      patchRemoteCache((songs) =>
        songs.map((s) => (s.id === link.id ? { ...s, visibility: result.data.visibility } : s)),
      );
      optsRef.current.refreshLibrary();
      return true;
    },
    [handleFailure, patchRemoteCache],
  );

  const enable = useCallback(
    async (
      localId: string,
      visibility: CloudWritableVisibility = "private",
    ): Promise<CloudLink | null> => {
      const opts = optsRef.current;
      const uid = opts.userId;
      if (!uid) return null;
      const existing = ownedLink(getSongEntry(localId));
      if (existing) {
        if (existing.visibility !== visibility && !(await setVisibility(localId, visibility))) {
          return null;
        }
        return ownedLink(getSongEntry(localId));
      }

      opts.flushOpenSong();
      const doc = loadSong(localId);
      if (!doc || busyRef.current.has(localId)) return null;
      const sent = JSON.stringify(doc);
      busyRef.current.add(localId);
      setState(localId, "syncing");
      const result = await createCloudSong(doc, visibility);
      busyRef.current.delete(localId);
      if (!result.ok) {
        setState(localId, null);
        opts.showToast("error", failureText(result));
        return null;
      }
      const meta = result.data;
      const entry = updateCloudLink(localId, () => ({
        id: meta.id,
        ownerId: uid,
        revision: meta.revision,
        visibility: meta.visibility,
        dirty: JSON.stringify(loadSong(localId)) !== sent,
      }));
      patchRemoteCache((songs) => [meta, ...songs.filter((s) => s.id !== meta.id)]);
      setState(localId, null);
      opts.refreshLibrary();
      if (entry?.cloud?.dirty) schedulePush(localId);
      return entry?.cloud ?? null;
    },
    [patchRemoteCache, schedulePush, setState, setVisibility],
  );

  const disable = useCallback(
    async (localId: string): Promise<boolean> => {
      const link = ownedLink(getSongEntry(localId));
      if (!link) return false;
      const result = await deleteCloudSong(link.id);
      if (!result.ok && result.kind !== "not-found") {
        optsRef.current.showToast("error", failureText(result));
        return false;
      }
      const timer = timersRef.current.get(localId);
      if (timer !== undefined) window.clearTimeout(timer);
      timersRef.current.delete(localId);
      patchRemoteCache((songs) => songs.filter((s) => s.id !== link.id));
      unlink(localId, link.id, false);
      return true;
    },
    [patchRemoteCache, unlink],
  );

  const keepLocal = useCallback(
    async (localId: string) => {
      const opts = optsRef.current;
      opts.flushOpenSong();
      const link = ownedLink(getSongEntry(localId));
      const doc = loadSong(localId);
      if (!link || !doc) return;
      // Overwrite on top of the revision the server reported in the conflict
      const base = conflictsRef.current.get(localId)?.revision ?? link.revision;
      const sent = JSON.stringify(doc);
      busyRef.current.add(localId);
      setState(localId, "syncing");
      const result = await updateCloudSong(link.id, doc, base);
      busyRef.current.delete(localId);
      if (!result.ok) {
        handleFailure(localId, link.id, result);
        return;
      }
      const meta = result.data;
      updateCloudLink(localId, (l) =>
        l?.id === link.id
          ? {
              ...l,
              revision: meta.revision,
              visibility: meta.visibility,
              dirty: JSON.stringify(loadSong(localId)) !== sent,
            }
          : l,
      );
      conflictsRef.current.delete(localId);
      patchRemoteCache((songs) => songs.map((s) => (s.id === meta.id ? meta : s)));
      setState(localId, null);
      opts.refreshLibrary();
      opts.showToast("ok", "Saved this version to the cloud.");
    },
    [handleFailure, patchRemoteCache, setState],
  );

  const takeCloud = useCallback(
    async (localId: string) => {
      const opts = optsRef.current;
      opts.flushOpenSong();
      const entry = getSongEntry(localId);
      const link = ownedLink(entry);
      const doc = loadSong(localId);
      if (!entry || !link || !doc) return;
      let keptAs: string | null = null;
      if (link.dirty) {
        // Never drop local work: keep it as an unlinked copy next to the song
        const copy = forkSong(doc, copyTitle(doc.title));
        try {
          saveSong(copy, { folderId: entry.folderId, cloud: null });
          keptAs = copy.title;
        } catch {
          opts.showToast("error", "Couldn't keep a copy of your version: browser storage is full.");
          return;
        }
      }
      if (await pull(localId, link.id, true)) {
        opts.showToast(
          "ok",
          keptAs
            ? `Loaded the cloud version. Your version is kept as “${keptAs}”.`
            : "Loaded the cloud version.",
        );
      }
      opts.refreshLibrary();
    },
    [pull],
  );

  const download = useCallback(async (cloudId: string): Promise<SongDocument | null> => {
    const opts = optsRef.current;
    const uid = opts.userId;
    if (!uid) return null;
    const already = listSongs().find((e) => e.cloud?.id === cloudId && e.cloud.ownerId === uid);
    if (already) return loadSong(already.id);
    const result = await getCloudSong(cloudId);
    if (!result.ok) {
      opts.showToast("error", failureText(result));
      return null;
    }
    // Keep the song's own id unless this browser already uses it for something else
    const id = getSongEntry(result.data.doc.id) ? newSongId() : result.data.doc.id;
    const doc: SongDocument = { ...result.data.doc, id };
    try {
      saveSong(doc, {
        folderId: null,
        cloud: {
          id: cloudId,
          ownerId: uid,
          revision: result.data.song.revision,
          visibility: result.data.song.visibility,
          dirty: false,
        },
      });
    } catch {
      opts.showToast("error", "Couldn't save it here: browser storage is full or turned off.");
      return null;
    }
    opts.refreshLibrary();
    return doc;
  }, []);

  const forget = useCallback(
    (entry: LibraryEntry) => {
      const link = ownedLink(entry);
      if (!link) return;
      const timer = timersRef.current.get(entry.id);
      if (timer !== undefined) window.clearTimeout(timer);
      timersRef.current.delete(entry.id);
      patchRemoteCache((songs) => songs.filter((s) => s.id !== link.id));
      void deleteCloudSong(link.id);
    },
    [patchRemoteCache],
  );

  // --- Derived state -----------------------------------------------------------------------
  const stateOf = useCallback(
    (entry: LibraryEntry): SongCloudState | null => {
      if (!entry.cloud) return null;
      if (!userId) return "signed-out";
      if (entry.cloud.ownerId !== userId) return "other-account";
      return transient[entry.id] ?? (entry.cloud.dirty ? "pending" : "synced");
    },
    [transient, userId],
  );

  const remoteOnly = useMemo(() => {
    if (!userId || !remote.data) return [];
    const linked = new Set(
      library.filter((e) => e.cloud?.ownerId === userId).map((e) => e.cloud?.id),
    );
    return remote.data.filter((s) => !linked.has(s.id));
  }, [library, remote.data, userId]);

  const summary = useMemo((): CloudSummary => {
    if (!enabled) return "local";
    const linked = library.filter((e) => e.cloud);
    if (!userId) return linked.length > 0 ? "signed-out" : "local";
    const states = linked.map(stateOf);
    if (states.some((s) => s === "conflict" || s === "behind")) return "attention";
    if (states.some((s) => s === "offline")) return "offline";
    if (states.some((s) => s === "syncing" || s === "pending")) return "syncing";
    if (remote.isError) return "offline";
    return linked.some((e) => e.cloud?.ownerId === userId) ? "synced" : "local";
  }, [enabled, library, remote.isError, stateOf, userId]);

  return {
    enabled,
    signedIn: enabled && userId !== null,
    summary,
    remoteOnly,
    stateOf,
    enable,
    disable,
    setVisibility,
    notifySaved,
    keepLocal,
    takeCloud,
    download,
    forget,
  };
}
