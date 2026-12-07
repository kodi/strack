import {
  cellKey,
  type ChannelStrip,
  type QuantizeCycles,
  type SceneRow,
  type SongDocument,
} from "@strack/schema";
import { createFileRoute } from "@tanstack/react-router";
import { Minimize2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CellFocusModal } from "@/components/CellFocusModal";
import { ChangelogModal } from "@/components/ChangelogModal";
import { GlobalDrawer, type DrawerTab } from "@/components/GlobalDrawer";
import { Kbd } from "@/components/Kbd";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { LibrarySidebar } from "@/components/LibrarySidebar";
import { Oscilloscope, type OscilloscopeMode } from "@/components/Oscilloscope";
import { SettingsModal, type SettingsTab } from "@/components/SettingsModal";
import { ShareModal } from "@/components/ShareModal";
import { Toast, type ToastMessage, type ToastTone } from "@/components/Toast";
import { TrackerMatrix } from "@/components/TrackerMatrix";
import { TransportBar, type SaveState } from "@/components/TransportBar";
import type { CloudMenuAction } from "@/components/LibrarySidebar";
import { CHANNEL_PALETTE } from "@/data/defaultSong";
import { createBlankSong, DEMO_SONGS } from "@/data/demoSongs";
import { strackEngine, type EngineSnapshot, type MixerStatics } from "@/engine/strackEngine";
import { useCloudSync } from "@/hooks/useCloudSync";
import { useTheme } from "@/hooks/useTheme";
import { authClient, useAppConfig } from "@/lib/auth";
import { hasUnseenChangelog, markChangelogSeen } from "@/lib/changelog";
import { cn } from "@/lib/cn";
import {
  channelLabels,
  effectiveMixerCode,
  formatMixerValue,
  generateMixerCode,
  MASTER_LABEL,
  MIXER_PARAMS,
  setMixerValue,
  syncMixerLabels,
} from "@/lib/mixerCode";
import {
  copyTitle,
  createFolder,
  deleteFolder,
  deleteSong,
  forkSong,
  getCurrentSongId,
  getSidebarOpen,
  listFolders,
  listSongs,
  loadSong,
  moveFolder,
  moveSong,
  renameFolder,
  renameSong,
  saveSong,
  setCurrentSongId,
  setSidebarOpen,
  type LibraryEntry,
  type LibraryFolder,
} from "@/lib/songLibrary";
import {
  decodeSongFromHash,
  downloadSongFile,
  parseSongJson,
  readShareHash,
} from "@/lib/songTransfer";

const AUTOSAVE_DELAY_MS = 500;
const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

export const Route = createFileRoute("/")({
  component: TrackerWorkspacePage,
});

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.isContentEditable
  ) {
    return true;
  }
  return Boolean(target.closest(".cm-editor"));
}

function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Writes plain values from the MIXER code into the strips (no code rewrite: they came from it). */
function applyMixerStatics(song: SongDocument, statics: MixerStatics): SongDocument {
  return {
    ...song,
    masterGain: statics.masterGain ?? song.masterGain,
    channels: song.channels.map((ch) => {
      const patch = statics.channels[ch.id];
      return patch ? { ...ch, ...patch } : ch;
    }),
  };
}

function firstLoadableSong(): SongDocument | null {
  for (const entry of listSongs()) {
    const song = loadSong(entry.id);
    if (song) return song;
  }
  return null;
}

/**
 * Opens the last song from the local library, or a fresh copy of the first demo on a first
 * visit. `saved` tells autosave whether the song already matches what is stored; `placeholder`
 * marks a first-visit demo shown only until a `#song=` share link replaces it (never saved).
 */
function bootstrapSong(): { song: SongDocument; saved: boolean; placeholder: boolean } {
  const currentId = getCurrentSongId();
  const stored = (currentId ? loadSong(currentId) : null) ?? firstLoadableSong();
  if (stored) return { song: stored, saved: true, placeholder: false };
  const firstDemo = DEMO_SONGS[0];
  return {
    song: forkSong(firstDemo ? firstDemo.create() : createBlankSong()),
    saved: false,
    placeholder: readShareHash(window.location.hash) !== null,
  };
}

function TrackerWorkspacePage() {
  const [initial] = useState(bootstrapSong);
  const [song, setSong] = useState<SongDocument>(initial.song);
  const songRef = useRef<SongDocument>(song);
  songRef.current = song;

  const [library, setLibrary] = useState<LibraryEntry[]>(() => listSongs());
  const [folders, setFolders] = useState<LibraryFolder[]>(() => listFolders());
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(() =>
    getSidebarOpen(typeof window !== "undefined" ? window.innerWidth >= 1024 : true),
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const { activeTheme } = useTheme();
  const [changelogUnseen, setChangelogUnseen] = useState(hasUnseenChangelog);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [engineState, setEngineState] = useState<EngineSnapshot>(() => strackEngine.getSnapshot());
  const [globalOpen, setGlobalOpen] = useState(false);
  const [globalDirty, setGlobalDirty] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("global");
  const [mixerDirty, setMixerDirty] = useState(false);
  const [masterScopeMode, setMasterScopeMode] = useState<OscilloscopeMode>("scope");
  const [masterScopeExpanded, setMasterScopeExpanded] = useState(false);
  const [mixerOpen, setMixerOpen] = useState(true);
  const getMasterAnalyser = useCallback(() => strackEngine.getMasterAnalyser(), []);
  const [dirtyCells, setDirtyCells] = useState<Record<string, boolean>>({});
  const [expandedCell, setExpandedCell] = useState<{
    channelId: string;
    sceneId: string;
  } | null>(null);

  // Sync song state (BPM, mixer controls, mute/solo) immediately into engine
  useEffect(() => {
    strackEngine.syncSongState(song);
  }, [song]);

  // Subscribe to engine state & cycle-quantized scene commits
  useEffect(() => {
    const unsubSnap = strackEngine.subscribe(setEngineState);
    const unsubCommit = strackEngine.onSceneCommit((commits) => {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) => {
          const match = commits.find((c) => c.channelId === ch.id);
          return match ? { ...ch, activeSceneId: match.sceneId } : ch;
        }),
      }));
    });

    return () => {
      unsubSnap();
      unsubCommit();
      strackEngine.stop();
    };
  }, []);

  // --- Toasts -------------------------------------------------------------------------------
  const showToast = useCallback((tone: ToastTone, text: string) => {
    setToast({ id: Date.now(), tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.tone === "error" ? 6000 : 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  // --- Local-first autosave ------------------------------------------------------------------
  // Every change is written to localStorage after a short pause; pending writes are flushed
  // before switching songs and when the page is hidden, so no edit is ever lost.
  const pendingSaveRef = useRef<SongDocument | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const lastSavedJsonRef = useRef<string | null>(
    initial.saved ? JSON.stringify(initial.song) : null,
  );
  const saveErrorShownRef = useRef(false);
  // Set once the cloud hook exists below; local saves never wait on it
  const notifySavedRef = useRef<(id: string) => void>(() => {});
  const placeholderIdRef = useRef<string | null>(initial.placeholder ? initial.song.id : null);

  const writeSong = useCallback(
    (doc: SongDocument, options?: { folderId?: string | null }): boolean => {
      if (doc.id === placeholderIdRef.current) return true;
      const json = JSON.stringify(doc);
      if (json === lastSavedJsonRef.current && options === undefined) {
        setSaveState("saved");
        return true;
      }
      try {
        saveSong(doc, options);
        lastSavedJsonRef.current = json;
        saveErrorShownRef.current = false;
        setSaveState("saved");
        setLibrary(listSongs());
        notifySavedRef.current(doc.id);
        return true;
      } catch {
        setSaveState("error");
        if (!saveErrorShownRef.current) {
          saveErrorShownRef.current = true;
          showToast(
            "error",
            "Couldn't save in this browser (storage full or turned off). Download a .strack.json backup from SHARE.",
          );
        }
        return false;
      }
    },
    [showToast],
  );

  const flushSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    pendingSaveRef.current = null;
    if (pending) writeSong(pending);
  }, [writeSong]);

  useEffect(() => {
    pendingSaveRef.current = song;
    if (JSON.stringify(song) !== lastSavedJsonRef.current) setSaveState("saving");
    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(flushSave, AUTOSAVE_DELAY_MS);
  }, [song, flushSave]);

  useEffect(() => {
    setCurrentSongId(song.id);
  }, [song.id]);

  useEffect(() => {
    const onHide = () => flushSave();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushSave();
    };
    // Another tab changed the library: refresh the list (the open song stays as it is here)
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith("strack:")) {
        setLibrary(listSongs());
        setFolders(listFolders());
      }
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
    };
  }, [flushSave]);

  // --- Song switching ------------------------------------------------------------------------
  /** Replaces the workspace song. `alreadySaved` skips the redundant first autosave write. */
  const openSongDocument = useCallback(
    (doc: SongDocument, alreadySaved: boolean) => {
      flushSave();
      strackEngine.loadSong(doc);
      if (alreadySaved) lastSavedJsonRef.current = JSON.stringify(doc);
      setSong(doc);
      setDirtyCells({});
      setGlobalDirty(false);
      setMixerDirty(false);
      setExpandedCell(null);
      setLibrary(listSongs());
    },
    [flushSave],
  );

  /** Saves a brand-new song (fresh id) into the library and opens it. */
  const addAndOpenSong = useCallback(
    (doc: SongDocument, folderId?: string | null): boolean => {
      flushSave();
      if (!writeSong(doc, folderId !== undefined ? { folderId } : undefined)) return false;
      openSongDocument(doc, true);
      return true;
    },
    [flushSave, openSongDocument, writeSong],
  );

  const handleToggleSidebar = useCallback(() => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      setSidebarOpen(next);
      return next;
    });
  }, []);

  const collapseOnMobile = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      setSidebarExpanded(false);
      setSidebarOpen(false);
    }
  }, []);

  const handleOpenLibrarySong = useCallback(
    (id: string) => {
      if (id === songRef.current.id) {
        collapseOnMobile();
        return;
      }
      flushSave();
      const doc = loadSong(id);
      if (!doc) {
        showToast("error", "That song is damaged and can't be opened.");
        setLibrary(listSongs());
        return;
      }
      openSongDocument(doc, true);
      collapseOnMobile();
    },
    [collapseOnMobile, flushSave, openSongDocument, showToast],
  );

  const handleNewSong = useCallback(
    (folderId?: string | null) => {
      if (addAndOpenSong(forkSong(createBlankSong()), folderId ?? null)) {
        collapseOnMobile();
      }
    },
    [addAndOpenSong, collapseOnMobile],
  );

  const handleLoadDemo = useCallback(
    (key: string) => {
      const demo = DEMO_SONGS.find((d) => d.key === key);
      if (!demo) return;
      if (addAndOpenSong(forkSong(demo.create()), null)) {
        collapseOnMobile();
        showToast("ok", `${demo.title} added to your songs. Press Space to play.`);
      }
    },
    [addAndOpenSong, collapseOnMobile, showToast],
  );

  const handleRenameSong = useCallback(
    (id: string, title: string) => {
      const trimmed = title.trim().slice(0, 100);
      if (!trimmed) return;
      if (id === songRef.current.id) {
        const nextDoc = { ...songRef.current, title: trimmed };
        songRef.current = nextDoc;
        setSong(nextDoc);
        writeSong(nextDoc);
        return;
      }
      if (renameSong(id, trimmed)) {
        setLibrary(listSongs());
        notifySavedRef.current(id);
      }
    },
    [writeSong],
  );

  const handleMoveSong = useCallback(
    (id: string, folderId: string | null) => {
      const moved = moveSong(id, folderId);
      if (!moved) return;
      setLibrary(listSongs());
      const destName = folderId ? listFolders().find((f) => f.id === folderId)?.name : null;
      showToast("info", `Moved “${moved.title}” to ${destName ? `“${destName}”` : "root"}.`);
    },
    [showToast],
  );

  const handleDuplicateSong = useCallback(
    (id: string) => {
      flushSave();
      const source = id === songRef.current.id ? songRef.current : loadSong(id);
      if (!source) return;
      const originalEntry = listSongs().find((e) => e.id === id);
      const copy = forkSong(source, copyTitle(source.title));
      try {
        saveSong(copy, { folderId: originalEntry?.folderId ?? null });
        setLibrary(listSongs());
        showToast("ok", `Saved a copy as “${copy.title}”.`);
      } catch {
        showToast("error", "Couldn't save the copy: browser storage is full or turned off.");
      }
    },
    [flushSave, showToast],
  );

  const handleDeleteSong = useCallback(
    (id: string) => {
      const entry = listSongs().find((e) => e.id === id);
      if (entry) cloudRef.current?.forget(entry);
      deleteSong(id);
      const remaining = listSongs();
      setLibrary(remaining);
      if (id === songRef.current.id) {
        // Drop the deleted song's pending write so it doesn't come back
        pendingSaveRef.current = null;
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        lastSavedJsonRef.current = null;
        const next = firstLoadableSong();
        if (next) {
          openSongDocument(next, true);
        } else {
          addAndOpenSong(forkSong(createBlankSong()), null);
        }
      }
      showToast("info", `Deleted “${entry?.title ?? "song"}”.`);
    },
    [addAndOpenSong, openSongDocument, showToast],
  );

  const handleExportSong = useCallback((id: string) => {
    const doc = id === songRef.current.id ? songRef.current : loadSong(id);
    if (doc) downloadSongFile(doc);
  }, []);

  const handleImportFile = useCallback(
    async (file: File, folderId?: string | null) => {
      if (file.size > MAX_IMPORT_BYTES) {
        showToast("error", "That file is too large to be a Strack song.");
        return;
      }
      const result = parseSongJson(await file.text());
      if (!result.ok) {
        showToast("error", `${file.name}: ${result.error}`);
        return;
      }
      if (addAndOpenSong(forkSong(result.song), folderId ?? null)) {
        collapseOnMobile();
        showToast("ok", `Imported “${result.song.title}”.`);
      }
    },
    [addAndOpenSong, collapseOnMobile, showToast],
  );

  // --- Folder CRUD ---------------------------------------------------------------------------
  const handleCreateFolder = useCallback(
    (name: string, parentId: string | null): LibraryFolder | null => {
      const res = createFolder(name, parentId);
      if (!res.ok) {
        showToast("error", res.error);
        return null;
      }
      setFolders(listFolders());
      return res.folder;
    },
    [showToast],
  );

  const handleRenameFolder = useCallback(
    (id: string, name: string): boolean => {
      const res = renameFolder(id, name);
      if (!res.ok) {
        showToast("error", res.error);
        return false;
      }
      setFolders(listFolders());
      return true;
    },
    [showToast],
  );

  const handleMoveFolder = useCallback(
    (id: string, targetParentId: string | null): boolean => {
      const res = moveFolder(id, targetParentId);
      if (!res.ok) {
        showToast("error", res.error);
        return false;
      }
      setFolders(listFolders());
      return true;
    },
    [showToast],
  );

  const handleDeleteFolder = useCallback(
    (id: string) => {
      const result = deleteFolder(id);
      if (!result) return;
      setFolders(listFolders());
      setLibrary(listSongs());
      const movedTotal = result.movedSongs + result.movedFolders;
      if (movedTotal > 0) {
        const dest = result.targetParentId
          ? (listFolders().find((f) => f.id === result.targetParentId)?.name ?? "parent folder")
          : "root";
        showToast("info", `Deleted folder “${result.folderName}”. Moved contents to ${dest}.`);
      } else {
        showToast("info", `Deleted folder “${result.folderName}”.`);
      }
    },
    [showToast],
  );

  // --- URL-hash share links (#song=...) --------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    const openFromHash = async () => {
      const payload = readShareHash(window.location.hash);
      if (!payload) return;
      const result = await decodeSongFromHash(payload);
      if (cancelled) return;
      // Drop the payload from the address bar so a reload doesn't import it twice
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (!result.ok) {
        showToast("error", result.error);
        // The link was broken: keep the first-visit demo after all
        if (placeholderIdRef.current !== null) {
          placeholderIdRef.current = null;
          writeSong(songRef.current);
        }
        return;
      }
      // The placeholder stays unsaveable while the shared song replaces it
      const opened = addAndOpenSong(forkSong(result.song));
      placeholderIdRef.current = null;
      if (opened) {
        showToast("ok", `Opened shared song “${result.song.title}”. A copy is now in your songs.`);
      }
    };
    void openFromHash();
    const onHashChange = () => void openFromHash();
    window.addEventListener("hashchange", onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [addAndOpenSong, showToast, writeSong]);

  // --- Cloud sync (optional accounts) --------------------------------------------------------
  const { data: appConfig } = useAppConfig();
  const authEnabled = Boolean(appConfig?.auth.enabled);
  const { data: session } = authClient.useSession();
  const refreshLibrary = useCallback(() => setLibrary(listSongs()), []);

  const cloud = useCloudSync({
    enabled: authEnabled,
    userId: authEnabled ? (session?.user.id ?? null) : null,
    library,
    currentSongId: song.id,
    refreshLibrary,
    flushOpenSong: flushSave,
    // Not playing, and nothing in the workspace that isn't saved yet (an autosave still
    // pending for an unchanged song is fine: it is skipped as identical)
    canReplaceOpenSong: () =>
      !strackEngine.getSnapshot().playing &&
      JSON.stringify(songRef.current) === lastSavedJsonRef.current,
    replaceOpenSong: (doc) => {
      openSongDocument(doc, true);
      showToast("info", `Loaded the newer version of “${doc.title}” from the cloud.`);
    },
    showToast,
  });
  notifySavedRef.current = cloud.notifySaved;
  const cloudRef = useRef(cloud);
  cloudRef.current = cloud;

  const handleCloudAction = useCallback(
    (action: CloudMenuAction, id: string) => {
      const c = cloudRef.current;
      void (async () => {
        if (action === "enable") {
          if (await c.enable(id)) showToast("ok", "Saved to the cloud. Changes now sync.");
        } else if (action === "disable") {
          if (await c.disable(id))
            showToast("info", "Removed the cloud copy. Kept in this browser.");
        } else if (action === "keep-local") {
          await c.keepLocal(id);
        } else {
          await c.takeCloud(id);
        }
      })();
    },
    [showToast],
  );

  const handleOpenCloudSong = useCallback(
    (cloudId: string) => {
      void (async () => {
        flushSave();
        const doc = await cloudRef.current.download(cloudId);
        if (!doc) return;
        openSongDocument(doc, true);
        collapseOnMobile();
      })();
    },
    [collapseOnMobile, flushSave, openSongDocument],
  );

  // --- Mixer as code -----------------------------------------------------------------------
  /** Runs the MIXER code: plain numbers move the strips, patterns become live automation. */
  const applyMixerCode = useCallback(async (): Promise<boolean> => {
    const result = await strackEngine.evaluateMixer(songRef.current);
    if (!result.ok) return false;
    const next = applyMixerStatics(songRef.current, result.statics);
    songRef.current = next;
    setSong((prev) => applyMixerStatics(prev, result.statics));
    setMixerDirty(false);
    return true;
  }, []);

  const handleMixerCodeChange = useCallback((mixerCode: string) => {
    setSong((prev) => ({ ...prev, mixerCode }));
    setMixerDirty(true);
  }, []);

  const handleRebuildMixer = useCallback(() => {
    setSong((prev) => ({ ...prev, mixerCode: generateMixerCode(prev) }));
    void strackEngine.evaluateMixer({ ...songRef.current, mixerCode: "" });
    setMixerDirty(false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    void (async () => {
      // Starting playback applies the MIXER code too, like it compiles the current cells
      if (!strackEngine.getSnapshot().playing && songRef.current.mixerCode.trim()) {
        await applyMixerCode();
      }
      await strackEngine.togglePlay(songRef.current);
    })();
  }, [applyMixerCode]);

  const handleTitleChange = useCallback((title: string) => {
    setSong((prev) => ({ ...prev, title }));
  }, []);

  const handleBpmChange = useCallback((bpm: number) => {
    setSong((prev) => ({ ...prev, bpm }));
  }, []);

  const handleMasterGainChange = useCallback((masterGain: number) => {
    setSong((prev) => ({
      ...prev,
      masterGain,
      mixerCode: prev.mixerCode.trim()
        ? setMixerValue(prev.mixerCode, MASTER_LABEL, "gain", formatMixerValue("gain", masterGain))
        : prev.mixerCode,
    }));
  }, []);

  const handleQuantizeChange = useCallback((quantize: QuantizeCycles) => {
    setSong((prev) => ({ ...prev, quantize }));
  }, []);

  const handleGlobalCodeChange = useCallback((globalCode: string) => {
    setSong((prev) => ({ ...prev, globalCode }));
    setGlobalDirty(true);
  }, []);

  const handleEvaluateGlobal = useCallback(async () => {
    const ok = await strackEngine.evaluateGlobal(songRef.current);
    if (ok) {
      setGlobalDirty(false);
    }
  }, []);

  const handleUpdateChannel = useCallback((channelId: string, patch: Partial<ChannelStrip>) => {
    // Touching an automated control hands it to the GUI until the MIXER code is applied again
    for (const param of MIXER_PARAMS) {
      if (patch[param] !== undefined) strackEngine.releaseAutomation(channelId, param);
    }
    setSong((prev) => {
      const channels = prev.channels.map((ch) => (ch.id === channelId ? { ...ch, ...patch } : ch));
      // GUI → code: follow renames, then rewrite just the literals that changed
      let mixerCode = syncMixerLabels(prev.mixerCode, prev.channels, channels);
      const label = channelLabels(channels).get(channelId);
      if (mixerCode.trim() && label) {
        for (const param of MIXER_PARAMS) {
          const value = patch[param];
          if (value !== undefined) {
            mixerCode = setMixerValue(mixerCode, label, param, formatMixerValue(param, value));
          }
        }
      }
      return { ...prev, channels, mixerCode };
    });
  }, []);

  const handleToggleMute = useCallback((channelId: string) => {
    setSong((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === channelId ? { ...ch, muted: !ch.muted } : ch)),
    }));
  }, []);

  const handleToggleSolo = useCallback((channelId: string) => {
    setSong((prev) => ({
      ...prev,
      channels: prev.channels.map((ch) => (ch.id === channelId ? { ...ch, solo: !ch.solo } : ch)),
    }));
  }, []);

  const handleAddChannel = useCallback(() => {
    setSong((prev) => {
      if (prev.channels.length >= 16) return prev;
      const usedOrbits = new Set(prev.channels.map((ch) => ch.orbit));
      let orbit = 0;
      while (usedOrbits.has(orbit) && orbit < 31) orbit++;

      const index = prev.channels.length;
      const color = CHANNEL_PALETTE[index % CHANNEL_PALETTE.length] ?? CHANNEL_PALETTE[0];
      const defaultSceneId = prev.channels[0]?.activeSceneId ?? prev.scenes[0]?.id ?? null;
      const id = nextId("ch");

      const newChannel: ChannelStrip = {
        id,
        name: `CH ${String(index + 1).padStart(2, "0")}`,
        color,
        orbit,
        muted: false,
        solo: false,
        gain: 1,
        lpf: 20000,
        lpq: 1,
        pan: 0.5,
        activeSceneId: defaultSceneId,
      };

      return {
        ...prev,
        channels: [...prev.channels, newChannel],
      };
    });
  }, []);

  const handleDeleteChannel = useCallback((channelId: string) => {
    setSong((prev) => {
      if (prev.channels.length <= 1) return prev;
      const nextCells = { ...prev.cells };
      for (const key of Object.keys(nextCells)) {
        if (key.startsWith(`${channelId}:`)) {
          delete nextCells[key];
        }
      }
      const channels = prev.channels.filter((ch) => ch.id !== channelId);
      return {
        ...prev,
        channels,
        cells: nextCells,
        mixerCode: syncMixerLabels(prev.mixerCode, prev.channels, channels),
      };
    });
    setExpandedCell((prev) => (prev?.channelId === channelId ? null : prev));
  }, []);

  const handleUpdateScene = useCallback((sceneId: string, patch: Partial<SceneRow>) => {
    setSong((prev) => ({
      ...prev,
      scenes: prev.scenes.map((sc) => (sc.id === sceneId ? { ...sc, ...patch } : sc)),
    }));
  }, []);

  const handleAddScene = useCallback(() => {
    setSong((prev) => {
      if (prev.scenes.length >= 32) return prev;
      const num = prev.scenes.length + 1;
      const newScene: SceneRow = {
        id: nextId("sc"),
        name: `${String(num).padStart(2, "0")} SCENE ${num}`,
      };
      return {
        ...prev,
        scenes: [...prev.scenes, newScene],
      };
    });
  }, []);

  const handleDeleteScene = useCallback((sceneId: string) => {
    setSong((prev) => {
      if (prev.scenes.length <= 1) return prev;
      const remainingScenes = prev.scenes.filter((sc) => sc.id !== sceneId);
      const fallbackSceneId = remainingScenes[0]?.id ?? null;
      const nextCells = { ...prev.cells };
      for (const key of Object.keys(nextCells)) {
        if (key.endsWith(`:${sceneId}`)) {
          delete nextCells[key];
        }
      }
      return {
        ...prev,
        scenes: remainingScenes,
        channels: prev.channels.map((ch) =>
          ch.activeSceneId === sceneId ? { ...ch, activeSceneId: fallbackSceneId } : ch,
        ),
        cells: nextCells,
      };
    });
    setExpandedCell((prev) => (prev?.sceneId === sceneId ? null : prev));
  }, []);

  const handleSelectCell = useCallback(async (channelId: string, sceneId: string | null) => {
    const latest = songRef.current;
    const { immediate } = await strackEngine.switchChannelScene(latest, channelId, sceneId);
    if (immediate) {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) =>
          ch.id === channelId ? { ...ch, activeSceneId: sceneId } : ch,
        ),
      }));
    }
  }, []);

  const handleLaunchScene = useCallback(async (sceneId: string) => {
    const latest = songRef.current;
    const { immediate } = await strackEngine.launchSceneRow(latest, sceneId);
    if (immediate) {
      setSong((prev) => ({
        ...prev,
        channels: prev.channels.map((ch) => ({ ...ch, activeSceneId: sceneId })),
      }));
    }
  }, []);

  const handleCellCodeChange = useCallback((channelId: string, sceneId: string, code: string) => {
    const key = cellKey(channelId, sceneId);
    setSong((prev) => ({
      ...prev,
      cells: {
        ...prev.cells,
        [key]: code,
      },
    }));
    setDirtyCells((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const handleEvaluateCell = useCallback(
    async (channelId: string, sceneId: string) => {
      const latest = songRef.current;
      const channel = latest.channels.find((ch) => ch.id === channelId);
      if (!channel) return;

      const isAlreadyActive = channel.activeSceneId === sceneId;
      const result = await strackEngine.compileCell(latest, channelId, sceneId, isAlreadyActive);
      if (result.ok) {
        const key = cellKey(channelId, sceneId);
        setDirtyCells((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });

        if (!isAlreadyActive) {
          await handleSelectCell(channelId, sceneId);
        }
      }
    },
    [handleSelectCell],
  );

  // Global performance keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl + . -> Play / Stop everywhere
      if (isMod && e.key === ".") {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      // Cmd/Ctrl + B -> Toggle song library sidebar
      if (isMod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        handleToggleSidebar();
        return;
      }

      // Space outside inputs/editors -> Play / Stop
      if (e.code === "Space" && !e.altKey && !isMod && !isEditableElement(e.target)) {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      // Alt + 1..8 -> Instant Mute; Shift + Alt + 1..8 -> Instant Solo
      // Use e.code so macOS Option-key special chars (¡™£¢) never break shortcuts
      if (e.altKey && !isMod && /^Digit[1-8]$/.test(e.code)) {
        const channelIndex = Number(e.code.slice(5)) - 1;
        const targetChannel = songRef.current.channels[channelIndex];
        if (targetChannel) {
          e.preventDefault();
          if (e.shiftKey) {
            handleToggleSolo(targetChannel.id);
          } else {
            handleToggleMute(targetChannel.id);
          }
        }
        return;
      }

      // Alt + Up/Down -> Queue adjacent scene row
      if (e.altKey && !isMod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        const currentSong = songRef.current;
        if (currentSong.scenes.length < 2) return;
        e.preventDefault();

        const snap = strackEngine.getSnapshot();
        const firstCh = currentSong.channels[0];
        const firstScene = currentSong.scenes[0];
        if (!firstScene) return;
        const currentSceneId =
          (firstCh && snap.pendingSwitches[firstCh.id]?.sceneId) ??
          firstCh?.activeSceneId ??
          firstScene.id;
        const currentIndex = Math.max(
          0,
          currentSong.scenes.findIndex((s) => s.id === currentSceneId),
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIndex =
          (currentIndex + delta + currentSong.scenes.length) % currentSong.scenes.length;
        const nextScene = currentSong.scenes[nextIndex];
        if (nextScene) {
          void handleLaunchScene(nextScene.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleLaunchScene,
    handleToggleMute,
    handleTogglePlay,
    handleToggleSidebar,
    handleToggleSolo,
  ]);

  const closeShare = useCallback(() => setShareOpen(false), []);
  const closeChangelog = useCallback(() => setChangelogOpen(false), []);
  const closeSettings = useCallback(() => setSettingsTab(null), []);
  const handleAccountDeleted = useCallback(() => {
    showToast(
      "ok",
      "Account deleted, with its cloud songs and share links. Songs in this browser are still here.",
    );
  }, [showToast]);

  const expandedChannel = expandedCell
    ? song.channels.find((c) => c.id === expandedCell.channelId)
    : undefined;
  const expandedScene = expandedCell
    ? song.scenes.find((s) => s.id === expandedCell.sceneId)
    : undefined;
  const expandedKey =
    expandedChannel && expandedScene ? cellKey(expandedChannel.id, expandedScene.id) : null;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-chassis text-bone">
      <TransportBar
        title={song.title}
        onTitleChange={handleTitleChange}
        bpm={song.bpm}
        onBpmChange={handleBpmChange}
        quantize={song.quantize}
        onQuantizeChange={handleQuantizeChange}
        playing={engineState.playing}
        loadingSamples={engineState.loadingSamples}
        samplesReady={engineState.samplesReady}
        onTogglePlay={handleTogglePlay}
        globalOpen={globalOpen}
        onToggleGlobal={() => setGlobalOpen((prev) => !prev)}
        hasGlobalError={engineState.globalError !== null || engineState.mixerError !== null}
        globalDirty={globalDirty}
        onAddChannel={handleAddChannel}
        onAddScene={handleAddScene}
        canAddChannel={song.channels.length < 16}
        canAddScene={song.scenes.length < 32}
        masterScopeMode={masterScopeMode === "spectro" ? "bars" : masterScopeMode}
        onToggleMasterScopeMode={() =>
          setMasterScopeMode((m) => (m === "scope" ? "bars" : "scope"))
        }
        masterScopeExpanded={masterScopeExpanded}
        onToggleMasterScopeExpanded={() => setMasterScopeExpanded((v) => !v)}
        mixerOpen={mixerOpen}
        onToggleMixer={() => setMixerOpen((v) => !v)}
        saveState={saveState}
        onOpenShare={() => {
          flushSave();
          setShareOpen(true);
        }}
        onOpenChangelog={() => {
          markChangelogSeen();
          setChangelogUnseen(false);
          setChangelogOpen(true);
        }}
        onOpenSettings={(tab = "theme") => setSettingsTab(tab)}
        changelogUnseen={changelogUnseen}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <LibrarySidebar
          expanded={sidebarExpanded}
          onToggleExpanded={handleToggleSidebar}
          entries={library}
          folders={folders}
          currentId={song.id}
          onOpenSong={handleOpenLibrarySong}
          onNewSong={handleNewSong}
          onRenameSong={handleRenameSong}
          onMoveSong={handleMoveSong}
          onDuplicateSong={handleDuplicateSong}
          onDeleteSong={handleDeleteSong}
          onExportSong={handleExportSong}
          onImportFile={(file, folderId) => void handleImportFile(file, folderId)}
          onLoadDemo={handleLoadDemo}
          onCreateFolder={handleCreateFolder}
          onRenameFolder={handleRenameFolder}
          onMoveFolder={handleMoveFolder}
          onDeleteFolder={handleDeleteFolder}
          cloud={cloud}
          onCloudAction={handleCloudAction}
          onOpenCloudSong={handleOpenCloudSong}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <GlobalDrawer
            open={globalOpen}
            code={song.globalCode}
            dirty={globalDirty}
            error={engineState.globalError}
            onChange={handleGlobalCodeChange}
            onEvaluate={() => void handleEvaluateGlobal()}
            tab={drawerTab}
            onTabChange={setDrawerTab}
            mixerCode={effectiveMixerCode(song)}
            mixerDerived={!song.mixerCode.trim()}
            mixerDirty={mixerDirty}
            mixerError={engineState.mixerError}
            automatedCount={Object.values(engineState.automation).reduce(
              (sum, flags) => sum + Object.keys(flags).length,
              0,
            )}
            onMixerChange={handleMixerCodeChange}
            onEvaluateMixer={() => void applyMixerCode()}
            onRebuildMixer={handleRebuildMixer}
            onTogglePlay={handleTogglePlay}
          />

          {masterScopeExpanded && (
            <section className="bevel-panel border-b border-track-seam bg-panel px-3 py-2">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold tracking-[0.12em] text-led-green uppercase">
                    Master Analyzer
                  </span>
                  <div className="flex items-center overflow-hidden rounded-[2px] border border-hairline bg-chassis font-mono text-[9px]">
                    <button
                      type="button"
                      onClick={() => setMasterScopeMode("scope")}
                      className={cn(
                        "cursor-pointer border-r border-hairline px-2 py-0.5 font-semibold transition-colors",
                        masterScopeMode === "scope"
                          ? "bg-led-green/18 text-led-green"
                          : "text-muted hover:text-bone",
                      )}
                    >
                      SCOPE
                    </button>
                    <button
                      type="button"
                      onClick={() => setMasterScopeMode("bars")}
                      className={cn(
                        "cursor-pointer border-r border-hairline px-2 py-0.5 font-semibold transition-colors",
                        masterScopeMode === "bars"
                          ? "bg-led-green/18 text-led-green"
                          : "text-muted hover:text-bone",
                      )}
                    >
                      BARS
                    </button>
                    <button
                      type="button"
                      onClick={() => setMasterScopeMode("spectro")}
                      className={cn(
                        "cursor-pointer px-2 py-0.5 font-semibold transition-colors",
                        masterScopeMode === "spectro"
                          ? "bg-led-green/18 text-led-green"
                          : "text-muted hover:text-bone",
                      )}
                    >
                      SPECTRO
                    </button>
                  </div>
                  <span className="hidden text-muted/75 sm:inline">
                    Click display to switch mode
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setMasterScopeExpanded(false)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] border border-hairline bg-panel-raised px-2 py-0.5 font-mono text-[9.5px] text-muted transition-colors hover:border-muted/50 hover:text-bone"
                  title="Collapse Master Analyzer"
                >
                  <Minimize2 className="size-3" />
                  <span>COLLAPSE</span>
                </button>
              </div>

              <Oscilloscope
                getAnalyser={getMasterAnalyser}
                active={engineState.playing}
                mode={masterScopeMode}
                color={activeTheme.tokens.ledGreen}
                label={
                  masterScopeMode === "scope"
                    ? "MASTER · SCOPE"
                    : masterScopeMode === "bars"
                      ? "MASTER · FFT BARS"
                      : "MASTER · SPECTROGRAM"
                }
                onClick={() =>
                  setMasterScopeMode((m) =>
                    m === "scope" ? "bars" : m === "bars" ? "spectro" : "scope",
                  )
                }
                title="Click to cycle Oscilloscope / Spectrum Bars / Spectrogram"
                className="h-24 w-full sm:h-28"
              />
            </section>
          )}

          <TrackerMatrix
            // Remount per song so editors, meters and peak readouts start fresh
            key={song.id}
            song={song}
            engineState={engineState}
            dirtyCells={dirtyCells}
            onUpdateChannel={handleUpdateChannel}
            onToggleMute={handleToggleMute}
            onToggleSolo={handleToggleSolo}
            onDeleteChannel={handleDeleteChannel}
            onUpdateScene={handleUpdateScene}
            onAddScene={handleAddScene}
            canAddScene={song.scenes.length < 32}
            onDeleteScene={handleDeleteScene}
            onLaunchScene={(sceneId) => void handleLaunchScene(sceneId)}
            onSelectCell={(channelId, sceneId) => void handleSelectCell(channelId, sceneId)}
            onCellCodeChange={handleCellCodeChange}
            onEvaluateCell={(channelId, sceneId) => void handleEvaluateCell(channelId, sceneId)}
            onExpandCell={(channelId, sceneId) => setExpandedCell({ channelId, sceneId })}
            onTogglePlay={handleTogglePlay}
            mixerOpen={mixerOpen}
            onMasterGainChange={handleMasterGainChange}
          />
        </div>
      </div>

      {/* Precision 28px Hardware Status Rail */}
      <footer className="flex h-7 shrink-0 items-center justify-between gap-3 border-t border-track-seam bg-panel px-3 text-[11px] text-muted select-none">
        <div className="flex min-w-0 items-center gap-2.5 overflow-hidden">
          <span
            className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px]"
            title="Standard Strudel synth & community sample packs"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                engineState.loadingSamples
                  ? "animate-pulse bg-led-amber"
                  : engineState.samplesReady
                    ? "bg-led-green"
                    : "bg-muted/45",
              )}
            />
            <span
              className={cn(
                "uppercase",
                engineState.loadingSamples
                  ? "text-led-amber"
                  : engineState.samplesReady
                    ? "text-led-green/90"
                    : "text-muted/80",
              )}
            >
              {engineState.loadingSamples
                ? "Loading samples"
                : engineState.samplesReady
                  ? "Audio ready"
                  : "Audio standby"}
            </span>
          </span>
          <span className="text-hairline">|</span>
          <span className="truncate text-[10.5px]">
            Powered by{" "}
            <a
              href="https://strudel.cc/"
              target="_blank"
              rel="noreferrer"
              className="text-bone/85 transition-colors hover:text-led-amber"
            >
              Strudel
            </a>{" "}
            <span className="text-muted/65">(AGPL-3.0)</span>
          </span>
          <span className="hidden text-hairline sm:inline">|</span>
          <a
            href="https://github.com/kodi/strack"
            target="_blank"
            rel="noreferrer"
            className="hidden text-[10.5px] text-bone/80 transition-colors hover:text-led-amber sm:inline"
          >
            GitHub
          </a>
          <span className="hidden text-hairline md:inline">|</span>
          <span className="hidden text-[10.5px] md:inline-flex">
            <LegalLinks />
          </span>
        </div>

        <div className="hidden shrink-0 items-center gap-3 text-[10.5px] text-muted lg:flex">
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⌘", "↵"]} />
            <span>Eval</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⌘", "."]} />
            <span>Play</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⌘", "B"]} />
            <span>Library</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⌥", "1–8"]} />
            <span>Mute</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⇧", "⌥", "1–8"]} />
            <span>Solo</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd keys={["⌥", "↑↓"]} />
            <span>Scene</span>
          </span>
        </div>
      </footer>

      {shareOpen && (
        <ShareModal
          song={song}
          cloud={
            cloud.enabled
              ? {
                  signedIn: cloud.signedIn,
                  link: (() => {
                    const entry = library.find((e) => e.id === song.id);
                    return entry?.cloud && entry.cloud.ownerId === session?.user.id
                      ? entry.cloud
                      : null;
                  })(),
                  onCreateLink: async () => (await cloud.enable(song.id, "unlisted")) !== null,
                  onMakePrivate: () => cloud.setVisibility(song.id, "private"),
                }
              : null
          }
          onClose={closeShare}
        />
      )}
      {changelogOpen && <ChangelogModal onClose={closeChangelog} />}
      {settingsTab && (
        <SettingsModal
          initialTab={settingsTab}
          onClose={closeSettings}
          onAccountDeleted={handleAccountDeleted}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {expandedChannel && expandedScene && expandedKey && (
        <CellFocusModal
          channel={expandedChannel}
          scene={expandedScene}
          code={song.cells[expandedKey] ?? ""}
          dirty={Boolean(dirtyCells[expandedKey])}
          error={engineState.cellErrors[expandedKey]}
          onChange={(nextCode) =>
            handleCellCodeChange(expandedChannel.id, expandedScene.id, nextCode)
          }
          onEvaluate={() => void handleEvaluateCell(expandedChannel.id, expandedScene.id)}
          onTogglePlay={handleTogglePlay}
          onClose={() => setExpandedCell(null)}
        />
      )}
    </div>
  );
}
