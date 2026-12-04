import {
  ArrowDownAZ,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Copy,
  Download,
  FileMusic,
  FilePlus2,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Music2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEMO_SONGS, type DemoSongEntry } from "@/data/demoSongs";
import type { CloudSummary, CloudSync, SongCloudState } from "@/hooks/useCloudSync";
import { cn } from "@/lib/cn";
import {
  canCreateSubfolder,
  canMoveFolder,
  getOpenFolderIds,
  MAX_FOLDER_NAME_LENGTH,
  setOpenFolderIds,
  type LibraryEntry,
  type LibraryFolder,
} from "@/lib/songLibrary";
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

function shortDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

type SortMode = "recent" | "name";

const CLOUD_STATE_UI: Record<
  SongCloudState,
  { icon: typeof Cloud; className: string; label: string }
> = {
  synced: { icon: CloudCheck, className: "text-led-cyan/80", label: "Synced to the cloud" },
  pending: { icon: CloudUpload, className: "text-led-amber/80", label: "Waiting to sync" },
  syncing: {
    icon: CloudUpload,
    className: "animate-pulse text-led-amber",
    label: "Syncing…",
  },
  conflict: {
    icon: CloudAlert,
    className: "text-led-red",
    label: "Changed here and on another device: open the menu to pick a version",
  },
  behind: {
    icon: CloudDownload,
    className: "text-led-amber",
    label: "A newer version is in the cloud: open the menu to load it",
  },
  offline: {
    icon: CloudOff,
    className: "text-led-red/80",
    label: "Couldn't reach the server: will retry",
  },
  "signed-out": {
    icon: CloudOff,
    className: "text-muted/60",
    label: "Cloud song: sign in to sync it",
  },
  "other-account": {
    icon: CloudOff,
    className: "text-muted/60",
    label: "Synced by a different account than the one signed in",
  },
};

const CLOUD_SUMMARY_UI: Record<CloudSummary, { text: string; className: string; title: string }> = {
  local: {
    text: "LOCAL",
    className: "text-led-green",
    title: "Songs are saved in this browser",
  },
  "signed-out": {
    text: "LOCAL",
    className: "text-muted",
    title: "Some songs sync to the cloud: sign in to sync them",
  },
  synced: { text: "SYNCED", className: "text-led-cyan", title: "Cloud songs are up to date" },
  syncing: { text: "SYNCING", className: "text-led-amber", title: "Sending changes…" },
  offline: {
    text: "OFFLINE",
    className: "text-led-red",
    title: "Can't reach the server. Everything is still saved in this browser.",
  },
  attention: {
    text: "CHECK",
    className: "text-led-red",
    title: "A song changed on two devices: open its menu to pick a version",
  },
};

export type CloudMenuAction = "enable" | "disable" | "keep-local" | "take-cloud";

type InspectTarget =
  | { kind: "song"; entry: LibraryEntry }
  | { kind: "folder"; folder: LibraryFolder }
  | { kind: "demo"; demo: DemoSongEntry };

type MenuState =
  | {
      kind: "song";
      id: string;
      x: number;
      y: number;
      subview: "main" | "move" | "delete" | "uncloud";
    }
  | { kind: "folder"; id: string; x: number; y: number; subview: "main" | "move" | "delete" };

type DragPayload = { kind: "song"; id: string } | { kind: "folder"; id: string };

const DND_MIME = "application/x-strack-library-item";

export interface LibrarySidebarProps {
  expanded: boolean;
  onToggleExpanded: () => void;
  entries: LibraryEntry[];
  folders: LibraryFolder[];
  currentId: string;
  onOpenSong: (id: string) => void;
  onNewSong: (folderId?: string | null) => void;
  onRenameSong: (id: string, title: string) => void;
  onMoveSong: (id: string, folderId: string | null) => void;
  onDuplicateSong: (id: string) => void;
  onDeleteSong: (id: string) => void;
  onExportSong: (id: string) => void;
  onImportFile: (file: File, folderId?: string | null) => void;
  onLoadDemo: (key: string) => void;
  onCreateFolder: (name: string, parentId: string | null) => LibraryFolder | null;
  onRenameFolder: (id: string, name: string) => boolean;
  onMoveFolder: (id: string, targetParentId: string | null) => boolean;
  onDeleteFolder: (id: string) => void;
  /** Cloud sync state and actions (accounts may be off: then `cloud.enabled` is false). */
  cloud: CloudSync;
  onCloudAction: (action: CloudMenuAction, id: string) => void;
  /** Download a cloud song that is not in this browser yet, then open it. */
  onOpenCloudSong: (cloudId: string) => void;
}

export function LibrarySidebar({
  expanded,
  onToggleExpanded,
  entries,
  folders,
  currentId,
  onOpenSong,
  onNewSong,
  onRenameSong,
  onMoveSong,
  onDuplicateSong,
  onDeleteSong,
  onExportSong,
  onImportFile,
  onLoadDemo,
  onCreateFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  cloud,
  onCloudAction,
  onOpenCloudSong,
}: LibrarySidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const importTargetFolderRef = useRef<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const inlineActionDoneRef = useRef(false);

  const [openFolders, setOpenFolders] = useState<Set<string>>(() => new Set(getOpenFolderIds()));
  const [demosOpen, setDemosOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [hovered, setHovered] = useState<InspectTarget | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [creatingIn, setCreatingIn] = useState<string | null | undefined>(undefined);
  const [creatingName, setCreatingName] = useState("");
  const [renaming, setRenaming] = useState<{
    kind: "song" | "folder";
    id: string;
    value: string;
  } | null>(null);
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTarget, setDropTarget] = useState<string | "root" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Keep relative timestamps fresh while the sidebar is open
  useEffect(() => {
    if (!expanded) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [expanded]);

  // Persist expanded folder ids
  const updateOpenFolders = useCallback((updater: (prev: Set<string>) => Set<string>) => {
    setOpenFolders((prev) => {
      const next = updater(prev);
      setOpenFolderIds(Array.from(next));
      return next;
    });
  }, []);

  const toggleFolder = useCallback(
    (id: string) => {
      updateOpenFolders((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [updateOpenFolders],
  );

  const expandFolderAndAncestors = useCallback(
    (folderId: string | null) => {
      if (!folderId) return;
      const byId = new Map(folders.map((f) => [f.id, f]));
      updateOpenFolders((prev) => {
        const next = new Set(prev);
        let cur = byId.get(folderId);
        const seen = new Set<string>();
        while (cur && !seen.has(cur.id)) {
          seen.add(cur.id);
          next.add(cur.id);
          cur = cur.parentId ? byId.get(cur.parentId) : undefined;
        }
        return next;
      });
    },
    [folders, updateOpenFolders],
  );

  // Close floating menu on outside click or Escape
  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMenu(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menu]);

  // Clear menu/hover when collapsing
  useEffect(() => {
    if (!expanded) {
      setMenu(null);
      setHovered(null);
      setCreatingIn(undefined);
      setRenaming(null);
    }
  }, [expanded]);

  // --- Derived tree structures ---------------------------------------------------------------
  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  /** Normalizes parentIds so dangling or cyclic references safely land at root. */
  const safeParentId = useCallback(
    (folder: LibraryFolder): string | null => {
      if (!folder.parentId || !folderById.has(folder.parentId)) return null;
      const seen = new Set<string>([folder.id]);
      let cur: LibraryFolder | undefined = folderById.get(folder.parentId);
      while (cur) {
        if (seen.has(cur.id)) return null;
        seen.add(cur.id);
        cur = cur.parentId ? folderById.get(cur.parentId) : undefined;
      }
      return folder.parentId;
    },
    [folderById],
  );

  const folderChildren = useMemo(() => {
    const map = new Map<string | null, LibraryFolder[]>();
    for (const f of folders) {
      const parent = safeParentId(f);
      const list = map.get(parent) ?? [];
      list.push(f);
      map.set(parent, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    }
    return map;
  }, [folders, safeParentId]);

  const sortedEntries = useMemo(() => {
    const copy = [...entries];
    if (sortMode === "name") {
      copy.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
    } else {
      copy.sort((a, b) => b.updatedAt - a.updatedAt);
    }
    return copy;
  }, [entries, sortMode]);

  const songsByFolder = useMemo(() => {
    const map = new Map<string | null, LibraryEntry[]>();
    for (const entry of sortedEntries) {
      const key = entry.folderId && folderById.has(entry.folderId) ? entry.folderId : null;
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [sortedEntries, folderById]);

  /** Recursive song + subfolder counts per folder id */
  const folderStats = useMemo(() => {
    const stats = new Map<
      string,
      { songs: number; subfolders: number; containsCurrent: boolean }
    >();
    const compute = (
      id: string,
    ): { songs: number; subfolders: number; containsCurrent: boolean } => {
      const cached = stats.get(id);
      if (cached) return cached;
      const directSongs = songsByFolder.get(id) ?? [];
      const kids = folderChildren.get(id) ?? [];
      let songs = directSongs.length;
      let subfolders = kids.length;
      let containsCurrent = directSongs.some((e) => e.id === currentId);
      for (const kid of kids) {
        const sub = compute(kid.id);
        songs += sub.songs;
        subfolders += sub.subfolders;
        if (sub.containsCurrent) containsCurrent = true;
      }
      const res = { songs, subfolders, containsCurrent };
      stats.set(id, res);
      return res;
    };
    for (const f of folders) compute(f.id);
    return stats;
  }, [folders, songsByFolder, folderChildren, currentId]);

  /** Flattened ordered folder list with depth, used for the "Move to…" picker */
  const flatFolders = useMemo(() => {
    const out: Array<{ folder: LibraryFolder; depth: number }> = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const f of folderChildren.get(parentId) ?? []) {
        out.push({ folder: f, depth });
        walk(f.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [folderChildren]);

  /** Returns breadcrumb path string for a folder id, e.g. "Sets / Techno" */
  const folderPath = useCallback(
    (folderId: string | null): string | null => {
      if (!folderId) return null;
      const parts: string[] = [];
      let cur = folderById.get(folderId);
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        parts.unshift(cur.name);
        cur = cur.parentId ? folderById.get(cur.parentId) : undefined;
      }
      return parts.length > 0 ? parts.join(" / ") : null;
    },
    [folderById],
  );

  // Search filtering
  const trimmedQuery = query.trim().toLowerCase();
  const visibleFolderIds = useMemo(() => {
    if (!trimmedQuery) return null;
    const matched = new Set<string>();
    const markAncestors = (folderId: string | null) => {
      let cur = folderId ? folderById.get(folderId) : undefined;
      const seen = new Set<string>();
      while (cur && !seen.has(cur.id)) {
        seen.add(cur.id);
        matched.add(cur.id);
        cur = cur.parentId ? folderById.get(cur.parentId) : undefined;
      }
    };
    for (const f of folders) {
      if (f.name.toLowerCase().includes(trimmedQuery)) markAncestors(f.id);
    }
    for (const e of entries) {
      if (e.title.toLowerCase().includes(trimmedQuery) || String(e.bpm).includes(trimmedQuery)) {
        markAncestors(e.folderId);
      }
    }
    return matched;
  }, [trimmedQuery, folders, entries, folderById]);

  const songMatchesQuery = useCallback(
    (entry: LibraryEntry) => {
      if (!trimmedQuery) return true;
      if (
        entry.title.toLowerCase().includes(trimmedQuery) ||
        String(entry.bpm).includes(trimmedQuery)
      ) {
        return true;
      }
      // Show songs inside a folder whose name directly matches the search
      if (entry.folderId) {
        const folder = folderById.get(entry.folderId);
        if (folder && folder.name.toLowerCase().includes(trimmedQuery)) return true;
      }
      return false;
    },
    [trimmedQuery, folderById],
  );

  const cloudOnlySongs = useMemo(
    () =>
      trimmedQuery
        ? cloud.remoteOnly.filter((s) => s.title.toLowerCase().includes(trimmedQuery))
        : cloud.remoteOnly,
    [cloud.remoteOnly, trimmedQuery],
  );

  const filteredDemos = useMemo(() => {
    if (!trimmedQuery) return DEMO_SONGS;
    return DEMO_SONGS.filter(
      (d) =>
        d.title.toLowerCase().includes(trimmedQuery) ||
        d.style.toLowerCase().includes(trimmedQuery) ||
        d.blurb.toLowerCase().includes(trimmedQuery) ||
        String(d.bpm).includes(trimmedQuery),
    );
  }, [trimmedQuery]);

  // --- Menu positioning ----------------------------------------------------------------------
  const openContextMenu = useCallback(
    (kind: "song" | "folder", id: string, x: number, y: number) => {
      const menuW = 204;
      const menuH = 220;
      const clampedX = Math.max(8, Math.min(x, window.innerWidth - menuW - 8));
      const clampedY = Math.max(8, Math.min(y, window.innerHeight - menuH - 8));
      setMenu({ kind, id, x: clampedX, y: clampedY, subview: "main" });
    },
    [],
  );

  // --- Inline folder creation ----------------------------------------------------------------
  const startCreateFolder = useCallback(
    (parentId: string | null) => {
      setMenu(null);
      if (parentId) expandFolderAndAncestors(parentId);
      inlineActionDoneRef.current = false;
      setCreatingIn(parentId);
      setCreatingName("");
    },
    [expandFolderAndAncestors],
  );

  const cancelCreateFolder = useCallback(() => {
    inlineActionDoneRef.current = true;
    setCreatingIn(undefined);
    setCreatingName("");
  }, []);

  const commitCreateFolder = useCallback(() => {
    if (inlineActionDoneRef.current || creatingIn === undefined) return;
    inlineActionDoneRef.current = true;
    const parentId = creatingIn;
    const name = creatingName.trim();
    setCreatingIn(undefined);
    setCreatingName("");
    if (!name) return;
    const created = onCreateFolder(name, parentId);
    if (created) {
      expandFolderAndAncestors(created.id);
    }
  }, [creatingIn, creatingName, onCreateFolder, expandFolderAndAncestors]);

  const startRename = useCallback((kind: "song" | "folder", id: string, value: string) => {
    setMenu(null);
    inlineActionDoneRef.current = false;
    setRenaming({ kind, id, value });
  }, []);

  const cancelRename = useCallback(() => {
    inlineActionDoneRef.current = true;
    setRenaming(null);
  }, []);

  const commitRename = useCallback(() => {
    if (inlineActionDoneRef.current || !renaming) return;
    inlineActionDoneRef.current = true;
    const { kind, id, value } = renaming;
    const trimmed = value.trim();
    setRenaming(null);
    if (!trimmed) return;
    if (kind === "song") {
      onRenameSong(id, trimmed);
    } else {
      onRenameFolder(id, trimmed);
    }
  }, [renaming, onRenameSong, onRenameFolder]);

  // --- Drag & Drop ---------------------------------------------------------------------------
  const readDragPayload = useCallback(
    (e: React.DragEvent): DragPayload | null => {
      if (dragging) return dragging;
      try {
        const raw = e.dataTransfer.getData(DND_MIME);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as DragPayload;
        if (
          parsed &&
          (parsed.kind === "song" || parsed.kind === "folder") &&
          typeof parsed.id === "string"
        ) {
          return parsed;
        }
      } catch {
        // Ignore malformed drag payload
      }
      return null;
    },
    [dragging],
  );

  const canDropOn = useCallback(
    (payload: DragPayload | null, targetFolderId: string | null): boolean => {
      if (!payload) return false;
      if (payload.kind === "song") {
        const entry = entries.find((e) => e.id === payload.id);
        if (!entry) return false;
        const currentFolder =
          entry.folderId && folderById.has(entry.folderId) ? entry.folderId : null;
        return currentFolder !== targetFolderId;
      }
      return canMoveFolder(folders, payload.id, targetFolderId);
    },
    [entries, folders, folderById],
  );

  const handleDropOn = useCallback(
    (e: React.DragEvent, targetFolderId: string | null) => {
      e.preventDefault();
      e.stopPropagation();
      const payload = readDragPayload(e);
      setDragging(null);
      setDropTarget(null);
      if (!payload || !canDropOn(payload, targetFolderId)) return;
      if (payload.kind === "song") {
        onMoveSong(payload.id, targetFolderId);
        if (targetFolderId) expandFolderAndAncestors(targetFolderId);
      } else {
        if (onMoveFolder(payload.id, targetFolderId) && targetFolderId) {
          expandFolderAndAncestors(targetFolderId);
        }
      }
    },
    [readDragPayload, canDropOn, onMoveSong, onMoveFolder, expandFolderAndAncestors],
  );

  const triggerImport = useCallback((folderId: string | null) => {
    importTargetFolderRef.current = folderId;
    fileInputRef.current?.click();
  }, []);

  // --- Inspector data ------------------------------------------------------------------------
  const currentEntry = useMemo(
    () => entries.find((e) => e.id === currentId) ?? null,
    [entries, currentId],
  );

  const inspectTarget: InspectTarget | null = useMemo(() => {
    if (hovered) {
      // Refresh song/folder from latest state so edits/moves reflect immediately
      if (hovered.kind === "song") {
        const fresh = entries.find((e) => e.id === hovered.entry.id);
        return fresh ? { kind: "song", entry: fresh } : null;
      }
      if (hovered.kind === "folder") {
        const fresh = folderById.get(hovered.folder.id);
        return fresh ? { kind: "folder", folder: fresh } : null;
      }
      return hovered;
    }
    return currentEntry ? { kind: "song", entry: currentEntry } : null;
  }, [hovered, entries, folderById, currentEntry]);

  // --- Render helpers ------------------------------------------------------------------------
  const renderCreateFolderInput = (depth: number) => (
    <div
      className="flex h-7 items-center gap-1.5 pr-2 font-mono"
      style={{ paddingLeft: `${depth * 14 + 8}px` }}
    >
      <FolderPlus className="size-3.5 shrink-0 text-led-amber" />
      <input
        type="text"
        value={creatingName}
        onChange={(e) => setCreatingName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitCreateFolder();
          } else if (e.key === "Escape") {
            e.preventDefault();
            cancelCreateFolder();
          }
        }}
        onBlur={commitCreateFolder}
        maxLength={MAX_FOLDER_NAME_LENGTH}
        placeholder="Folder name…"
        autoFocus
        aria-label="New folder name"
        className="h-5 min-w-0 flex-1 rounded-xs border border-led-amber/60 bg-chassis px-1.5 text-[11px] text-bone placeholder:text-muted/60 focus:outline-none"
      />
    </div>
  );

  const renderSongRow = (entry: LibraryEntry, depth: number) => {
    const isCurrent = entry.id === currentId;
    const isRenaming = renaming?.kind === "song" && renaming.id === entry.id;
    const isMenuOpen = menu?.kind === "song" && menu.id === entry.id;

    return (
      <li
        key={entry.id}
        draggable={!isRenaming}
        onDragStart={(e) => {
          const payload: DragPayload = { kind: "song", id: entry.id };
          setDragging(payload);
          e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDragging(null);
          setDropTarget(null);
        }}
        onMouseEnter={() => setHovered({ kind: "song", entry })}
        onContextMenu={(e) => {
          e.preventDefault();
          openContextMenu("song", entry.id, e.clientX, e.clientY);
        }}
        className={cn(
          "group relative flex h-7 items-center gap-1 pr-1.5 font-mono transition-colors select-none",
          isCurrent
            ? "bg-led-cyan/10 text-bone before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-led-cyan"
            : "text-bone/85 hover:bg-panel-raised/80 hover:text-bone",
          dragging?.kind === "song" && dragging.id === entry.id && "opacity-45",
        )}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
      >
        {depth > 0 && <TreeGuides depth={depth} />}

        {isRenaming ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <FileMusic className="size-3.5 shrink-0 text-led-cyan" />
            <input
              type="text"
              value={renaming.value}
              onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  cancelRename();
                }
              }}
              onBlur={commitRename}
              maxLength={100}
              autoFocus
              aria-label="Rename song"
              className="h-5 min-w-0 flex-1 rounded-xs border border-led-cyan/60 bg-chassis px-1.5 text-[11px] text-bone focus:outline-none"
            />
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => onOpenSong(entry.id)}
              onFocus={() => setHovered({ kind: "song", entry })}
              className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"
            >
              {isCurrent ? (
                <span className="flex size-3.5 shrink-0 items-center justify-center">
                  <span className="size-1.5 rounded-full bg-led-cyan shadow-[0_0_6px_var(--color-led-cyan)]" />
                </span>
              ) : (
                <FileMusic className="size-3.5 shrink-0 text-muted/70 group-hover:text-bone/80" />
              )}
              <span
                className={cn(
                  "truncate text-[11px]",
                  isCurrent ? "font-semibold text-bone" : "font-normal",
                )}
              >
                {entry.title}
              </span>
            </button>

            {(() => {
              const state = cloud.stateOf(entry);
              if (!state) return null;
              const ui = CLOUD_STATE_UI[state];
              const Icon = ui.icon;
              return (
                <span title={ui.label} className="inline-flex shrink-0">
                  <Icon className={cn("size-3", ui.className)} aria-label={ui.label} />
                </span>
              );
            })()}

            <span
              className={cn(
                "shrink-0 pr-0.5 text-[9px] text-muted/70 tabular-nums",
                isMenuOpen ? "hidden" : "group-hover:hidden",
              )}
            >
              {entry.bpm}
            </span>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = e.currentTarget.getBoundingClientRect();
                openContextMenu("song", entry.id, rect.right - 200, rect.bottom + 4);
              }}
              aria-label={`Actions for ${entry.title}`}
              className={cn(
                "size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-chassis hover:text-bone",
                isMenuOpen
                  ? "inline-flex bg-chassis text-bone"
                  : "hidden group-hover:inline-flex [@media(hover:none)]:inline-flex",
              )}
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </>
        )}
      </li>
    );
  };

  const renderFolderBranch = (folder: LibraryFolder, depth: number) => {
    if (visibleFolderIds && !visibleFolderIds.has(folder.id)) return null;

    const isOpen = trimmedQuery ? true : openFolders.has(folder.id);
    const isRenaming = renaming?.kind === "folder" && renaming.id === folder.id;
    const isMenuOpen = menu?.kind === "folder" && menu.id === folder.id;
    const stats = folderStats.get(folder.id) ?? {
      songs: 0,
      subfolders: 0,
      containsCurrent: false,
    };
    const isDropHere = dropTarget === folder.id;
    const childFolders = folderChildren.get(folder.id) ?? [];
    const childSongs = (songsByFolder.get(folder.id) ?? []).filter(songMatchesQuery);

    return (
      <li key={folder.id}>
        <div
          draggable={!isRenaming}
          onDragStart={(e) => {
            const payload: DragPayload = { kind: "folder", id: folder.id };
            setDragging(payload);
            e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            setDragging(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => {
            if (canDropOn(dragging, folder.id)) {
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "move";
              if (dropTarget !== folder.id) setDropTarget(folder.id);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget.contains(e.relatedTarget as Node)) return;
            if (dropTarget === folder.id) setDropTarget(null);
          }}
          onDrop={(e) => handleDropOn(e, folder.id)}
          onMouseEnter={() => setHovered({ kind: "folder", folder })}
          onContextMenu={(e) => {
            e.preventDefault();
            openContextMenu("folder", folder.id, e.clientX, e.clientY);
          }}
          className={cn(
            "group relative flex h-7 items-center gap-1 pr-1.5 font-mono transition-colors select-none",
            isDropHere
              ? "bg-led-amber/15 text-led-amber ring-1 ring-inset ring-led-amber/60"
              : "text-bone/90 hover:bg-panel-raised/70",
            dragging?.kind === "folder" && dragging.id === folder.id && "opacity-45",
          )}
          style={{ paddingLeft: `${depth * 14 + 6}px` }}
        >
          {depth > 0 && <TreeGuides depth={depth} />}

          {isRenaming ? (
            <div className="flex min-w-0 flex-1 items-center gap-1.5 pl-1">
              <Folder className="size-3.5 shrink-0 text-led-amber" />
              <input
                type="text"
                value={renaming.value}
                onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitRename();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    cancelRename();
                  }
                }}
                onBlur={commitRename}
                maxLength={MAX_FOLDER_NAME_LENGTH}
                autoFocus
                aria-label="Rename folder"
                className="h-5 min-w-0 flex-1 rounded-xs border border-led-amber/60 bg-chassis px-1.5 text-[11px] text-bone focus:outline-none"
              />
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => toggleFolder(folder.id)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  startRename("folder", folder.id, folder.name);
                }}
                onFocus={() => setHovered({ kind: "folder", folder })}
                className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 text-left"
                aria-expanded={isOpen}
              >
                {isOpen ? (
                  <ChevronDown className="size-3 shrink-0 text-muted" />
                ) : (
                  <ChevronRight className="size-3 shrink-0 text-muted" />
                )}
                <span className="relative flex shrink-0 items-center">
                  {isOpen ? (
                    <FolderOpen className="size-3.5 text-led-amber" />
                  ) : (
                    <Folder className="size-3.5 text-led-amber/80" />
                  )}
                  {!isOpen && stats.containsCurrent && (
                    <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-led-cyan shadow-[0_0_5px_var(--color-led-cyan)]" />
                  )}
                </span>
                <span className="truncate text-[11px] font-medium text-bone">{folder.name}</span>
              </button>

              <span
                className={cn(
                  "shrink-0 pr-0.5 text-[9px] text-muted/70 tabular-nums",
                  isMenuOpen ? "hidden" : "group-hover:hidden",
                )}
              >
                {stats.songs}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  openContextMenu("folder", folder.id, rect.right - 200, rect.bottom + 4);
                }}
                aria-label={`Actions for folder ${folder.name}`}
                className={cn(
                  "size-5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-muted hover:bg-chassis hover:text-bone",
                  isMenuOpen
                    ? "inline-flex bg-chassis text-bone"
                    : "hidden group-hover:inline-flex [@media(hover:none)]:inline-flex",
                )}
              >
                <MoreHorizontal className="size-3.5" />
              </button>
            </>
          )}
        </div>

        {isOpen && (
          <ul>
            {creatingIn === folder.id && <li>{renderCreateFolderInput(depth + 1)}</li>}
            {childFolders.map((kid) => renderFolderBranch(kid, depth + 1))}
            {childSongs.map((entry) => renderSongRow(entry, depth + 1))}
            {childFolders.length === 0 && childSongs.length === 0 && creatingIn !== folder.id && (
              <li
                className="relative flex h-6 items-center font-mono text-[10px] text-muted/60 italic"
                style={{ paddingLeft: `${(depth + 1) * 14 + 12}px` }}
              >
                <TreeGuides depth={depth + 1} />
                Empty folder
              </li>
            )}
          </ul>
        )}
      </li>
    );
  };

  // --- Collapsed narrow rail -----------------------------------------------------------------
  if (!expanded) {
    return (
      <aside
        aria-label="Song library (collapsed)"
        className="bevel-panel flex w-10 shrink-0 flex-col items-center gap-2 border-r-2 border-track-seam bg-panel py-2 font-mono select-none"
      >
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={false}
          aria-label="Expand song library"
          title="Expand song library (⌘B)"
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-led-amber/60 hover:text-led-amber"
        >
          <PanelLeftOpen className="size-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onNewSong(null)}
          aria-label="New song"
          title="New song"
          className="inline-flex size-7 cursor-pointer items-center justify-center rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-led-green/50 hover:text-led-green"
        >
          <FilePlus2 className="size-3.5" />
        </button>

        <div className="my-0.5 h-px w-5 bg-hairline" />

        <button
          type="button"
          onClick={onToggleExpanded}
          title="Expand song library (⌘B)"
          className="group flex flex-1 cursor-pointer flex-col items-center gap-2 py-2 text-muted transition-colors hover:text-bone"
        >
          <span className="rounded-xs bg-chassis px-1 py-0.5 text-[9px] font-semibold text-led-amber tabular-nums">
            {entries.length}
          </span>
          <span className="text-[10px] font-bold tracking-[0.22em] uppercase [writing-mode:vertical-rl] rotate-180">
            SONGS
          </span>
        </button>
      </aside>
    );
  }

  // --- Expanded permanent sidebar ------------------------------------------------------------
  const rootFolders = folderChildren.get(null) ?? [];
  const rootSongs = (songsByFolder.get(null) ?? []).filter(songMatchesQuery);
  const canDropOnRoot = canDropOn(dragging, null);
  const hasVisibleLibraryItems =
    creatingIn === null ||
    rootSongs.length > 0 ||
    rootFolders.some((f) => !visibleFolderIds || visibleFolderIds.has(f.id));

  return (
    <>
      {/* Mobile backdrop when sidebar overlays small screens */}
      <div
        className="fixed inset-0 z-30 bg-black/50 sm:hidden"
        onClick={onToggleExpanded}
        aria-hidden="true"
      />

      <aside
        aria-label="Song library"
        className="bevel-panel z-40 flex h-full w-[268px] shrink-0 flex-col border-r-2 border-track-seam bg-panel max-sm:absolute max-sm:inset-y-0 max-sm:left-0 max-sm:shadow-2xl"
      >
        {/* Header */}
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-hairline px-2.5 font-mono">
          <div className="flex items-center gap-1.5">
            <Music2 className="size-3.5 text-led-amber" />
            <span className="text-[11px] font-bold tracking-widest text-bone">LIBRARY</span>
            <span
              title={CLOUD_SUMMARY_UI[cloud.summary].title}
              className={cn(
                "inline-flex items-center gap-1 rounded-xs bg-chassis px-1 py-0.5 text-[8px] font-semibold tracking-wider",
                CLOUD_SUMMARY_UI[cloud.summary].className,
              )}
            >
              {cloud.summary !== "local" && <Cloud className="size-2.5" />}
              {CLOUD_SUMMARY_UI[cloud.summary].text}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={true}
            aria-label="Collapse song library"
            title="Collapse song library (⌘B)"
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-muted/60 hover:text-bone"
          >
            <PanelLeftClose className="size-3.5" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="grid shrink-0 grid-cols-3 gap-1 border-b border-hairline px-2.5 py-2 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => onNewSong(null)}
            className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded border border-led-green/40 bg-led-green/10 font-semibold text-led-green transition-colors hover:bg-led-green/20"
            title="Create a new blank song"
          >
            <FilePlus2 className="size-3" />
            <span>SONG</span>
          </button>
          <button
            type="button"
            onClick={() => startCreateFolder(null)}
            className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-led-amber/50 hover:text-led-amber"
            title="Create a new folder"
          >
            <FolderPlus className="size-3" />
            <span>FOLDER</span>
          </button>
          <button
            type="button"
            onClick={() => triggerImport(null)}
            className="inline-flex h-7 cursor-pointer items-center justify-center gap-1 rounded border border-hairline bg-panel-raised text-muted transition-colors hover:border-muted/60 hover:text-bone"
            title={`Import a ${SONG_FILE_EXTENSION} file`}
          >
            <Upload className="size-3" />
            <span>IMPORT</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={`${SONG_FILE_EXTENSION},.json,application/json`}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onImportFile(file, importTargetFolderRef.current);
              importTargetFolderRef.current = null;
            }}
          />
        </div>

        {/* Filter & Sort */}
        <div className="flex shrink-0 items-center gap-1 border-b border-hairline px-2.5 py-1.5 font-mono">
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search className="pointer-events-none absolute left-2 size-3 text-muted/70" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter songs…"
              aria-label="Filter songs and folders"
              className="h-6 w-full rounded-xs border border-hairline bg-chassis pr-6 pl-6 text-[10px] text-bone placeholder:text-muted/60 focus:border-led-cyan/60 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear filter"
                className="absolute right-1.5 cursor-pointer text-muted hover:text-bone"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSortMode((m) => (m === "recent" ? "name" : "recent"))}
            title={
              sortMode === "recent"
                ? "Sorted by recently edited (click for A–Z)"
                : "Sorted A–Z (click for recently edited)"
            }
            aria-label={`Sort songs: currently ${sortMode === "recent" ? "recently edited" : "alphabetical"}`}
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-xs border border-hairline bg-chassis text-muted transition-colors hover:border-muted/60 hover:text-bone"
          >
            {sortMode === "recent" ? (
              <Clock className="size-3" />
            ) : (
              <ArrowDownAZ className="size-3" />
            )}
          </button>
        </div>

        {/* File Tree + Demos */}
        <div
          className="min-h-0 flex-1 overflow-y-auto"
          onMouseLeave={() => {
            if (!menu) setHovered(null);
          }}
        >
          {/* MY SONGS tree */}
          <section
            className={cn(
              "pt-1.5 pb-2 transition-colors",
              dropTarget === "root" && "bg-led-amber/5 ring-1 ring-inset ring-led-amber/40",
            )}
            onDragOver={(e) => {
              if (canDropOnRoot) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dropTarget !== "root") setDropTarget("root");
              }
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node)) return;
              if (dropTarget === "root") setDropTarget(null);
            }}
            onDrop={(e) => handleDropOn(e, null)}
          >
            <div className="mb-1 flex items-center justify-between px-2.5 font-mono text-[9px] font-semibold tracking-widest text-muted">
              <span>
                MY SONGS · <span className="tabular-nums">{entries.length}</span>
              </span>
              {canDropOnRoot && (
                <span
                  className={cn(
                    "rounded-xs px-1 py-0.5 text-[8px] tracking-wider",
                    dropTarget === "root" ? "bg-led-amber/20 text-led-amber" : "text-muted/80",
                  )}
                >
                  DROP FOR ROOT
                </span>
              )}
            </div>

            {!hasVisibleLibraryItems ? (
              <p className="px-2.5 py-2 font-mono text-[10px] text-muted">
                {trimmedQuery ? "No matching songs or folders." : "No saved songs yet."}
              </p>
            ) : (
              <ul>
                {creatingIn === null && <li>{renderCreateFolderInput(0)}</li>}
                {rootFolders.map((folder) => renderFolderBranch(folder, 0))}
                {rootSongs.map((entry) => renderSongRow(entry, 0))}
              </ul>
            )}
          </section>

          {/* Cloud songs of this account that are not in this browser yet */}
          {cloud.signedIn && cloudOnlySongs.length > 0 && (
            <section className="border-t border-hairline pt-1.5 pb-2">
              <div className="mb-1 flex items-center justify-between px-2.5 font-mono text-[9px] font-semibold tracking-widest text-muted">
                <span>
                  IN THE CLOUD · <span className="tabular-nums">{cloudOnlySongs.length}</span>
                </span>
                <Cloud className="size-2.5 text-led-cyan/70" />
              </div>
              <ul>
                {cloudOnlySongs.map((remote) => (
                  <li key={remote.id} className="group">
                    <button
                      type="button"
                      onClick={() => onOpenCloudSong(remote.id)}
                      title="Download to this browser and open"
                      className="flex h-7 w-full cursor-pointer items-center gap-1.5 px-2.5 text-left font-mono transition-colors hover:bg-panel-raised/80"
                    >
                      <CloudDownload className="size-3 shrink-0 text-led-cyan/70 group-hover:text-led-cyan" />
                      <span className="min-w-0 flex-1 truncate text-[11px] text-bone/85 group-hover:text-led-cyan">
                        {remote.title}
                      </span>
                      <span className="shrink-0 text-[9px] text-muted/70 tabular-nums">
                        {Math.round(remote.bpm)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* DEMOS section (collapsible) */}
          <section className="border-t border-hairline pt-1.5 pb-3">
            <button
              type="button"
              onClick={() => setDemosOpen((v) => !v)}
              aria-expanded={demosOpen}
              className="mb-1 flex w-full cursor-pointer items-center justify-between px-2.5 py-0.5 font-mono text-[9px] font-semibold tracking-widest text-muted hover:text-bone"
            >
              <span className="flex items-center gap-1">
                {demosOpen ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
                <span>
                  DEMOS · <span className="tabular-nums">{filteredDemos.length}</span>
                </span>
              </span>
              <Sparkles className="size-2.5 text-led-amber/70" />
            </button>

            {demosOpen && (
              <ul>
                {filteredDemos.length === 0 ? (
                  <li className="px-2.5 py-1.5 font-mono text-[10px] text-muted">
                    No matching demos.
                  </li>
                ) : (
                  filteredDemos.map((demo) => (
                    <li
                      key={demo.key}
                      onMouseEnter={() => setHovered({ kind: "demo", demo })}
                      className="group"
                    >
                      <button
                        type="button"
                        onClick={() => onLoadDemo(demo.key)}
                        onFocus={() => setHovered({ kind: "demo", demo })}
                        className="flex h-7 w-full cursor-pointer items-center gap-1.5 px-2.5 text-left font-mono transition-colors hover:bg-panel-raised/80"
                      >
                        <Sparkles className="size-3 shrink-0 text-led-amber/75 group-hover:text-led-amber" />
                        <span className="min-w-0 flex-1 truncate text-[11px] text-bone/85 group-hover:text-led-amber">
                          {demo.title}
                        </span>
                        <span className="shrink-0 text-[9px] text-muted/70 tabular-nums">
                          {demo.bpm}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </section>
        </div>

        {/* Bottom Hardware Inspector Bay — shows full song/folder/demo card on hover */}
        <InspectorBay
          target={inspectTarget}
          currentId={currentId}
          now={now}
          folderPath={folderPath}
          folderStats={folderStats}
        />
      </aside>

      {/* Floating Context / Action Menu */}
      {menu && (
        <ContextMenu
          ref={menuRef}
          menu={menu}
          setMenu={setMenu}
          entries={entries}
          folders={folders}
          flatFolders={flatFolders}
          folderById={folderById}
          folderStats={folderStats}
          onNewSongInFolder={(folderId) => {
            setMenu(null);
            expandFolderAndAncestors(folderId);
            onNewSong(folderId);
          }}
          onNewSubfolder={(parentId) => startCreateFolder(parentId)}
          onImportInFolder={(folderId) => {
            setMenu(null);
            expandFolderAndAncestors(folderId);
            triggerImport(folderId);
          }}
          onStartRename={startRename}
          onMoveSong={(id, folderId) => {
            setMenu(null);
            onMoveSong(id, folderId);
            if (folderId) expandFolderAndAncestors(folderId);
          }}
          onMoveFolder={(id, parentId) => {
            setMenu(null);
            if (onMoveFolder(id, parentId) && parentId) expandFolderAndAncestors(parentId);
          }}
          onDuplicateSong={(id) => {
            setMenu(null);
            onDuplicateSong(id);
          }}
          onExportSong={(id) => {
            setMenu(null);
            onExportSong(id);
          }}
          onDeleteSong={(id) => {
            setMenu(null);
            onDeleteSong(id);
          }}
          cloud={cloud}
          onCloudAction={(action, id) => {
            setMenu(null);
            onCloudAction(action, id);
          }}
          onDeleteFolder={(id) => {
            setMenu(null);
            onDeleteFolder(id);
          }}
        />
      )}
    </>
  );
}

// --- Subcomponents ---------------------------------------------------------------------------

function TreeGuides({ depth }: { depth: number }) {
  return (
    <>
      {Array.from({ length: depth }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px bg-hairline/70"
          style={{ left: `${i * 14 + 12}px` }}
        />
      ))}
    </>
  );
}

function InspectorBay({
  target,
  currentId,
  now,
  folderPath,
  folderStats,
}: {
  target: InspectTarget | null;
  currentId: string;
  now: number;
  folderPath: (folderId: string | null) => string | null;
  folderStats: Map<string, { songs: number; subfolders: number; containsCurrent: boolean }>;
}) {
  return (
    <div className="min-h-[88px] shrink-0 border-t-2 border-track-seam bg-chassis px-3 py-2 font-mono">
      {!target && (
        <p className="text-[10px] leading-relaxed text-muted">
          Hover any song, folder, or demo to inspect details.
        </p>
      )}

      {target?.kind === "song" && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 text-[9px]">
            <span className="flex items-center gap-1 font-semibold tracking-wider uppercase">
              {target.entry.id === currentId ? (
                <>
                  <span className="size-1.5 rounded-full bg-led-cyan shadow-[0_0_5px_var(--color-led-cyan)]" />
                  <span className="text-led-cyan">ACTIVE</span>
                </>
              ) : (
                <span className="text-muted">SONG</span>
              )}
            </span>
            <span
              className="truncate text-muted/80"
              title={folderPath(target.entry.folderId) ?? "Root"}
            >
              {folderPath(target.entry.folderId) ?? "Root"}
            </span>
          </div>

          <div
            className="line-clamp-1 text-[11px] font-semibold text-bone"
            title={target.entry.title}
          >
            {target.entry.title}
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[9px] tabular-nums">
            <span className="rounded-xs border border-hairline bg-panel px-1.5 py-0.5 text-led-amber">
              {target.entry.bpm} BPM
            </span>
            <span className="rounded-xs border border-hairline bg-panel px-1.5 py-0.5 text-bone/90">
              {target.entry.channels} CH
            </span>
            <span className="rounded-xs border border-hairline bg-panel px-1.5 py-0.5 text-bone/90">
              {target.entry.scenes} SC
            </span>
          </div>

          <div className="flex items-center justify-between text-[9px] text-muted tabular-nums">
            <span>Edited {timeAgo(target.entry.updatedAt, now)}</span>
            <span>Created {shortDate(target.entry.createdAt)}</span>
          </div>
        </div>
      )}

      {target?.kind === "folder" &&
        (() => {
          const stats = folderStats.get(target.folder.id) ?? {
            songs: 0,
            subfolders: 0,
            containsCurrent: false,
          };
          const parentTrail = folderPath(target.folder.parentId);
          return (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-1.5 text-[9px]">
                <span className="font-semibold tracking-wider text-led-amber uppercase">
                  FOLDER
                </span>
                <span className="truncate text-muted/80">{parentTrail ?? "Root"}</span>
              </div>
              <div
                className="line-clamp-1 text-[11px] font-semibold text-bone"
                title={target.folder.name}
              >
                {target.folder.name}
              </div>
              <div className="flex flex-wrap items-center gap-1 text-[9px] tabular-nums">
                <span className="rounded-xs border border-hairline bg-panel px-1.5 py-0.5 text-bone/90">
                  {stats.songs} {stats.songs === 1 ? "SONG" : "SONGS"}
                </span>
                {stats.subfolders > 0 && (
                  <span className="rounded-xs border border-hairline bg-panel px-1.5 py-0.5 text-muted">
                    {stats.subfolders} {stats.subfolders === 1 ? "FOLDER" : "FOLDERS"}
                  </span>
                )}
              </div>
              <div className="text-[9px] text-muted">Drag songs here · right-click for actions</div>
            </div>
          );
        })()}

      {target?.kind === "demo" && (
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1.5 text-[9px]">
            <span className="rounded-xs bg-panel-raised px-1 py-0.5 font-semibold tracking-wider text-led-amber">
              {target.demo.style}
            </span>
            <span className="text-muted tabular-nums">{target.demo.bpm} BPM · DEMO</span>
          </div>
          <div className="line-clamp-1 text-[11px] font-semibold text-bone">
            {target.demo.title}
          </div>
          <p className="line-clamp-2 text-[9.5px] leading-snug text-muted">{target.demo.blurb}</p>
        </div>
      )}
    </div>
  );
}

interface ContextMenuProps {
  ref: React.RefObject<HTMLDivElement | null>;
  menu: MenuState;
  setMenu: React.Dispatch<React.SetStateAction<MenuState | null>>;
  entries: LibraryEntry[];
  folders: LibraryFolder[];
  flatFolders: Array<{ folder: LibraryFolder; depth: number }>;
  folderById: Map<string, LibraryFolder>;
  folderStats: Map<string, { songs: number; subfolders: number; containsCurrent: boolean }>;
  onNewSongInFolder: (folderId: string) => void;
  onNewSubfolder: (parentId: string) => void;
  onImportInFolder: (folderId: string) => void;
  onStartRename: (kind: "song" | "folder", id: string, currentValue: string) => void;
  onMoveSong: (id: string, folderId: string | null) => void;
  onMoveFolder: (id: string, targetParentId: string | null) => void;
  onDuplicateSong: (id: string) => void;
  onExportSong: (id: string) => void;
  onDeleteSong: (id: string) => void;
  onDeleteFolder: (id: string) => void;
  cloud: CloudSync;
  onCloudAction: (action: CloudMenuAction, id: string) => void;
}

function ContextMenu({
  ref,
  menu,
  setMenu,
  entries,
  folders,
  flatFolders,
  folderById,
  folderStats,
  onNewSongInFolder,
  onNewSubfolder,
  onImportInFolder,
  onStartRename,
  onMoveSong,
  onMoveFolder,
  onDuplicateSong,
  onExportSong,
  onDeleteSong,
  onDeleteFolder,
  cloud,
  onCloudAction,
}: ContextMenuProps) {
  const song = menu.kind === "song" ? entries.find((e) => e.id === menu.id) : undefined;
  const folder = menu.kind === "folder" ? folderById.get(menu.id) : undefined;

  if (!song && !folder) return null;
  const cloudState = song ? cloud.stateOf(song) : null;
  const syncedHere =
    cloudState !== null && cloudState !== "signed-out" && cloudState !== "other-account";

  const itemClass =
    "flex w-full cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[11px] text-bone/90 transition-colors hover:bg-panel-raised hover:text-bone";

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: menu.x, top: menu.y }}
      className="fixed z-50 w-52 rounded border border-hairline bg-panel p-1 font-mono shadow-2xl"
    >
      {menu.subview === "main" && song && (
        <>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onStartRename("song", song.id, song.title)}
          >
            <Pencil className="size-3.5 text-muted" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => setMenu({ ...menu, subview: "move" })}
          >
            <FolderInput className="size-3.5 text-muted" />
            <span className="flex-1">Move to…</span>
            <ChevronRight className="size-3 text-muted" />
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onDuplicateSong(song.id)}
          >
            <Copy className="size-3.5 text-muted" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onExportSong(song.id)}
          >
            <Download className="size-3.5 text-muted" />
            <span>Download file</span>
          </button>
          {cloud.signedIn && (
            <>
              <div className="my-1 h-px bg-hairline" />
              {cloudState === "conflict" && (
                <>
                  <p className="px-2 pt-0.5 pb-1 text-[9.5px] leading-snug text-led-red">
                    Changed here and on another device.
                  </p>
                  <button
                    type="button"
                    role="menuitem"
                    className={itemClass}
                    onClick={() => onCloudAction("keep-local", song.id)}
                  >
                    <CloudUpload className="size-3.5 text-led-cyan" />
                    <span>Keep this version</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={itemClass}
                    onClick={() => onCloudAction("take-cloud", song.id)}
                  >
                    <CloudDownload className="size-3.5 text-led-amber" />
                    <span>Use cloud version</span>
                  </button>
                </>
              )}
              {cloudState === "behind" && (
                <button
                  type="button"
                  role="menuitem"
                  className={itemClass}
                  onClick={() => onCloudAction("take-cloud", song.id)}
                >
                  <CloudDownload className="size-3.5 text-led-amber" />
                  <span>Load cloud version</span>
                </button>
              )}
              {syncedHere ? (
                <button
                  type="button"
                  role="menuitem"
                  className={itemClass}
                  onClick={() => {
                    if (menu.kind === "song") setMenu({ ...menu, subview: "uncloud" });
                  }}
                >
                  <CloudOff className="size-3.5 text-muted" />
                  <span>Stop cloud sync…</span>
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  className={itemClass}
                  onClick={() => onCloudAction("enable", song.id)}
                >
                  <CloudUpload className="size-3.5 text-led-cyan" />
                  <span>Save to cloud</span>
                </button>
              )}
            </>
          )}
          <div className="my-1 h-px bg-hairline" />
          <button
            type="button"
            role="menuitem"
            className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[11px] text-led-red transition-colors hover:bg-led-red/15"
            onClick={() => setMenu({ ...menu, subview: "delete" })}
          >
            <Trash2 className="size-3.5" />
            <span>Delete song</span>
          </button>
        </>
      )}

      {menu.subview === "main" && folder && (
        <>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onNewSongInFolder(folder.id)}
          >
            <FilePlus2 className="size-3.5 text-led-green" />
            <span>New song here</span>
          </button>
          {canCreateSubfolder(folders, folder.id) && (
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => onNewSubfolder(folder.id)}
            >
              <FolderPlus className="size-3.5 text-led-amber" />
              <span>New subfolder</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onImportInFolder(folder.id)}
          >
            <Upload className="size-3.5 text-muted" />
            <span>Import file here</span>
          </button>
          <div className="my-1 h-px bg-hairline" />
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => onStartRename("folder", folder.id, folder.name)}
          >
            <Pencil className="size-3.5 text-muted" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={itemClass}
            onClick={() => setMenu({ ...menu, subview: "move" })}
          >
            <FolderInput className="size-3.5 text-muted" />
            <span className="flex-1">Move to…</span>
            <ChevronRight className="size-3 text-muted" />
          </button>
          <div className="my-1 h-px bg-hairline" />
          <button
            type="button"
            role="menuitem"
            className="flex w-full cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 text-left text-[11px] text-led-red transition-colors hover:bg-led-red/15"
            onClick={() => setMenu({ ...menu, subview: "delete" })}
          >
            <Trash2 className="size-3.5" />
            <span>Delete folder</span>
          </button>
        </>
      )}

      {menu.subview === "move" && (song || folder) && (
        <div>
          <button
            type="button"
            onClick={() => setMenu({ ...menu, subview: "main" })}
            className="mb-1 flex w-full cursor-pointer items-center gap-1 border-b border-hairline px-2 py-1 text-[10px] font-semibold tracking-wider text-muted hover:text-bone"
          >
            <ChevronLeft className="size-3" />
            <span>MOVE TO</span>
          </button>
          <div className="max-h-48 overflow-y-auto">
            {(() => {
              const isAtRoot = song
                ? !song.folderId || !folderById.has(song.folderId)
                : !folder!.parentId || !folderById.has(folder!.parentId);
              const rootAllowed = song ? !isAtRoot : canMoveFolder(folders, folder!.id, null);
              return (
                <button
                  type="button"
                  disabled={!rootAllowed}
                  onClick={() =>
                    song ? onMoveSong(song.id, null) : onMoveFolder(folder!.id, null)
                  }
                  className={cn(
                    "flex w-full items-center justify-between gap-2 rounded-xs px-2 py-1.5 text-left text-[11px]",
                    rootAllowed
                      ? "cursor-pointer text-bone/90 hover:bg-panel-raised hover:text-bone"
                      : "cursor-default text-muted/60",
                  )}
                >
                  <span className="truncate">Root (no folder)</span>
                  {isAtRoot && <Check className="size-3 shrink-0 text-led-cyan" />}
                </button>
              );
            })()}
            {flatFolders.map(({ folder: dest, depth }) => {
              const isCurrentDest = song ? song.folderId === dest.id : folder!.parentId === dest.id;
              const allowed = song
                ? song.folderId !== dest.id
                : canMoveFolder(folders, folder!.id, dest.id);
              if (!allowed && !isCurrentDest) return null;
              return (
                <button
                  key={dest.id}
                  type="button"
                  disabled={!allowed}
                  onClick={() =>
                    song ? onMoveSong(song.id, dest.id) : onMoveFolder(folder!.id, dest.id)
                  }
                  style={{ paddingLeft: `${depth * 10 + 8}px` }}
                  className={cn(
                    "flex w-full items-center justify-between gap-1.5 rounded-xs py-1.5 pr-2 text-left text-[11px]",
                    allowed
                      ? "cursor-pointer text-bone/90 hover:bg-panel-raised hover:text-bone"
                      : "cursor-default text-muted/60",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Folder className="size-3 shrink-0 text-led-amber/80" />
                    <span className="truncate">{dest.name}</span>
                  </span>
                  {isCurrentDest && <Check className="size-3 shrink-0 text-led-cyan" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {menu.subview === "delete" && song && (
        <div className="space-y-2 p-1.5">
          <p className="text-[10px] leading-snug text-bone">
            Delete <span className="font-semibold text-led-red">“{song.title}”</span> from this
            browser{syncedHere ? " and the cloud" : ""}?
          </p>
          {syncedHere && song.cloud?.visibility !== "private" && (
            <p className="text-[9.5px] leading-snug text-muted">Its share link stops working.</p>
          )}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDeleteSong(song.id)}
              className="flex-1 cursor-pointer rounded-xs border border-led-red/60 bg-led-red/15 py-1 text-[10px] font-bold text-led-red hover:bg-led-red/25"
            >
              DELETE
            </button>
            <button
              type="button"
              onClick={() => setMenu(null)}
              className="flex-1 cursor-pointer rounded-xs border border-hairline bg-panel-raised py-1 text-[10px] text-muted hover:text-bone"
            >
              KEEP
            </button>
          </div>
        </div>
      )}

      {menu.subview === "uncloud" && song && (
        <div className="space-y-2 p-1.5">
          <p className="text-[10px] leading-snug text-bone">
            Remove the cloud copy of <span className="font-semibold">“{song.title}”</span>?
          </p>
          <p className="text-[9.5px] leading-snug text-muted">
            It stays in this browser. Other devices keep their own copy, and its share link stops
            working.
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onCloudAction("disable", song.id)}
              className="flex-1 cursor-pointer rounded-xs border border-led-amber/60 bg-led-amber/15 py-1 text-[10px] font-bold text-led-amber hover:bg-led-amber/25"
            >
              REMOVE
            </button>
            <button
              type="button"
              onClick={() => setMenu(null)}
              className="flex-1 cursor-pointer rounded-xs border border-hairline bg-panel-raised py-1 text-[10px] text-muted hover:text-bone"
            >
              KEEP
            </button>
          </div>
        </div>
      )}

      {menu.subview === "delete" &&
        folder &&
        (() => {
          const stats = folderStats.get(folder.id) ?? {
            songs: 0,
            subfolders: 0,
            containsCurrent: false,
          };
          const parentName = folder.parentId ? folderById.get(folder.parentId)?.name : null;
          return (
            <div className="space-y-2 p-1.5">
              <p className="text-[10px] leading-snug text-bone">
                Delete folder <span className="font-semibold text-led-red">“{folder.name}”</span>?
              </p>
              {(stats.songs > 0 || stats.subfolders > 0) && (
                <p className="text-[9.5px] leading-snug text-muted">
                  Contents stay safe and move up to {parentName ? `“${parentName}”` : "root"}.
                </p>
              )}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDeleteFolder(folder.id)}
                  className="flex-1 cursor-pointer rounded-xs border border-led-red/60 bg-led-red/15 py-1 text-[10px] font-bold text-led-red hover:bg-led-red/25"
                >
                  DELETE
                </button>
                <button
                  type="button"
                  onClick={() => setMenu(null)}
                  className="flex-1 cursor-pointer rounded-xs border border-hairline bg-panel-raised py-1 text-[10px] text-muted hover:text-bone"
                >
                  KEEP
                </button>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
