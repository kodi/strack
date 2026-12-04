import {
  libraryFolderSchema,
  songDocumentSchema,
  songVisibilitySchema,
  type LibraryFolder,
  type SongDocument,
  type SongVisibility,
} from "@strack/schema";

/**
 * Local-first song library and folder tree on `localStorage`.
 *
 * Layout (all keys prefixed `strack:`):
 * - `strack:library`        → LibraryEntry[] index (metadata + folderId, cheap to list)
 * - `strack:folders`        → LibraryFolder[] tree nodes (parentId: null = root)
 * - `strack:song:<id>`      → full SongDocument JSON
 * - `strack:current`        → id of the song open in the workspace
 * - `strack:sidebar-open`   → "1" | "0" (persisted expanded/collapsed state)
 * - `strack:folder-open`    → string[] of expanded folder ids
 *
 * Every read is validated; corrupt entries are skipped, never thrown.
 *
 * Cloud: an entry's `cloud` links it to its server copy (`/api/songs/:id`). Local storage stays
 * the source of truth; `cloud.dirty` marks local edits the server has not seen yet.
 */

const INDEX_KEY = "strack:library";
const FOLDERS_KEY = "strack:folders";
const CURRENT_KEY = "strack:current";
const SONG_PREFIX = "strack:song:";
const SIDEBAR_OPEN_KEY = "strack:sidebar-open";
const FOLDER_OPEN_KEY = "strack:folder-open";

export const MAX_FOLDER_DEPTH = 5;
export const MAX_FOLDER_NAME_LENGTH = 48;

/** Link from a local song to its cloud copy. */
export interface CloudLink {
  /** Server id, also the share id in `/p/:id`. */
  id: string;
  /** Account that owns the cloud copy: other accounts signed in here never sync it. */
  ownerId: string;
  /** Server revision this local copy was last in step with. */
  revision: number;
  visibility: SongVisibility;
  /** Local edits not pushed yet. */
  dirty: boolean;
}

export interface LibraryEntry {
  id: string;
  title: string;
  bpm: number;
  channels: number;
  scenes: number;
  folderId: string | null;
  createdAt: number;
  updatedAt: number;
  cloud: CloudLink | null;
}

export type { LibraryFolder };

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    // Access can throw (privacy mode / disabled storage)
    return null;
  }
}

function randomToken(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
}

export function newSongId(): string {
  return `song-${Date.now().toString(36)}-${randomToken()}`;
}

export function newFolderId(): string {
  return `fld-${Date.now().toString(36)}-${randomToken()}`;
}

function parseCloudLink(value: unknown): CloudLink | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const visibility = songVisibilitySchema.safeParse(v.visibility);
  if (
    typeof v.id !== "string" ||
    typeof v.ownerId !== "string" ||
    typeof v.revision !== "number" ||
    !visibility.success
  ) {
    return null;
  }
  return {
    id: v.id,
    ownerId: v.ownerId,
    revision: v.revision,
    visibility: visibility.data,
    dirty: v.dirty === true,
  };
}

function parseLibraryEntry(value: unknown): LibraryEntry | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.id !== "string" ||
    typeof v.title !== "string" ||
    typeof v.updatedAt !== "number" ||
    typeof v.createdAt !== "number"
  ) {
    return null;
  }
  return {
    id: v.id,
    title: v.title,
    bpm: typeof v.bpm === "number" ? v.bpm : 120,
    channels: typeof v.channels === "number" ? v.channels : 0,
    scenes: typeof v.scenes === "number" ? v.scenes : 0,
    folderId: typeof v.folderId === "string" && v.folderId.length > 0 ? v.folderId : null,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
    cloud: parseCloudLink(v.cloud),
  };
}

export function listSongs(): LibraryEntry[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: LibraryEntry[] = [];
    for (const item of parsed) {
      const entry = parseLibraryEntry(item);
      if (entry) entries.push(entry);
    }
    return entries.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

function writeIndex(entries: LibraryEntry[]): void {
  storage()?.setItem(INDEX_KEY, JSON.stringify(entries));
}

export function loadSong(id: string): SongDocument | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(SONG_PREFIX + id);
    if (!raw) return null;
    const result = songDocumentSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function getSongEntry(id: string): LibraryEntry | null {
  return listSongs().find((e) => e.id === id) ?? null;
}

/**
 * Writes a song and refreshes its index entry. Throws on quota / storage errors so the
 * caller can tell the user their work is not being saved. A cloud-linked song is marked
 * dirty unless `cloud` is given (a pull from the server passes the fresh link).
 */
export function saveSong(
  song: SongDocument,
  options?: { folderId?: string | null; cloud?: CloudLink | null },
): LibraryEntry {
  const store = storage();
  if (!store) {
    throw new Error("Local storage is unavailable in this browser");
  }
  const now = Date.now();
  const entries = listSongs();
  const existing = entries.find((e) => e.id === song.id);
  const folderId =
    options && "folderId" in options ? (options.folderId ?? null) : (existing?.folderId ?? null);
  const entry: LibraryEntry = {
    id: song.id,
    title: song.title,
    bpm: song.bpm,
    channels: song.channels.length,
    scenes: song.scenes.length,
    folderId,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    cloud:
      options && "cloud" in options
        ? (options.cloud ?? null)
        : existing?.cloud
          ? { ...existing.cloud, dirty: true }
          : null,
  };
  store.setItem(SONG_PREFIX + song.id, JSON.stringify(song));
  writeIndex([entry, ...entries.filter((e) => e.id !== song.id)]);
  return entry;
}

export function renameSong(id: string, rawTitle: string): LibraryEntry | null {
  const title = rawTitle.trim().slice(0, 100);
  if (!title) return null;
  const store = storage();
  if (!store) return null;
  const doc = loadSong(id);
  const entries = listSongs();
  const existing = entries.find((e) => e.id === id);
  if (!existing) return null;
  const now = Date.now();
  if (doc) {
    store.setItem(SONG_PREFIX + id, JSON.stringify({ ...doc, title }));
  }
  const updated: LibraryEntry = {
    ...existing,
    title,
    updatedAt: now,
    cloud: existing.cloud ? { ...existing.cloud, dirty: true } : null,
  };
  writeIndex([updated, ...entries.filter((e) => e.id !== id)]);
  return updated;
}

/**
 * Updates only the cloud link (no content change). `update` receives the current link and
 * returns the next one; returning null unlinks. Returns the new entry, or null if missing.
 */
export function updateCloudLink(
  id: string,
  update: (link: CloudLink | null) => CloudLink | null,
): LibraryEntry | null {
  const store = storage();
  if (!store) return null;
  const entries = listSongs();
  const existing = entries.find((e) => e.id === id);
  if (!existing) return null;
  const updated: LibraryEntry = { ...existing, cloud: update(existing.cloud) };
  try {
    writeIndex(entries.map((e) => (e.id === id ? updated : e)));
  } catch {
    return null;
  }
  return updated;
}

export function moveSong(id: string, folderId: string | null): LibraryEntry | null {
  const store = storage();
  if (!store) return null;
  const targetFolderId = folderId && listFolders().some((f) => f.id === folderId) ? folderId : null;
  const entries = listSongs();
  const existing = entries.find((e) => e.id === id);
  if (!existing) return null;
  if (existing.folderId === targetFolderId) return existing;
  const updated: LibraryEntry = { ...existing, folderId: targetFolderId };
  writeIndex(entries.map((e) => (e.id === id ? updated : e)));
  return updated;
}

export function deleteSong(id: string): void {
  const store = storage();
  if (!store) return;
  store.removeItem(SONG_PREFIX + id);
  writeIndex(listSongs().filter((e) => e.id !== id));
  if (store.getItem(CURRENT_KEY) === id) {
    store.removeItem(CURRENT_KEY);
  }
}

export function getCurrentSongId(): string | null {
  try {
    return storage()?.getItem(CURRENT_KEY) ?? null;
  } catch {
    return null;
  }
}

export function setCurrentSongId(id: string): void {
  try {
    storage()?.setItem(CURRENT_KEY, id);
  } catch {
    // Non-fatal: next visit falls back to the most recent song
  }
}

/** Returns a copy of `song` under a fresh id (optionally retitled), ready to save as a new entry. */
export function forkSong(song: SongDocument, title?: string): SongDocument {
  return {
    ...structuredClone(song),
    id: newSongId(),
    title: (title ?? song.title).slice(0, 100),
  };
}

/** Picks a "COPY" title that stays within the schema's 100 char limit. */
export function copyTitle(title: string): string {
  const base = title.replace(/ \(COPY( \d+)?\)$/, "").slice(0, 88);
  const taken = new Set(listSongs().map((e) => e.title));
  let candidate = `${base} (COPY)`;
  for (let n = 2; taken.has(candidate) && n < 100; n++) {
    candidate = `${base} (COPY ${n})`;
  }
  return candidate.slice(0, 100);
}

// --- Folders ---------------------------------------------------------------------------------

export function listFolders(): LibraryFolder[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(FOLDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const folders: LibraryFolder[] = [];
    for (const item of parsed) {
      const result = libraryFolderSchema.safeParse(item);
      if (result.success) folders.push(result.data);
    }
    return folders.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  } catch {
    return [];
  }
}

function writeFolders(folders: LibraryFolder[]): void {
  storage()?.setItem(FOLDERS_KEY, JSON.stringify(folders));
}

/** Returns 0-based depth of `folderId` (0 = root-level folder), or -1 if null/missing. */
export function getFolderDepth(folders: LibraryFolder[], folderId: string | null): number {
  if (!folderId) return -1;
  const byId = new Map(folders.map((f) => [f.id, f]));
  let depth = 0;
  let current = byId.get(folderId);
  const seen = new Set<string>();
  while (current && current.parentId && !seen.has(current.id)) {
    seen.add(current.id);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    depth++;
    current = parent;
  }
  return current ? depth : -1;
}

/** Returns height of subtree rooted at `folderId` (0 if leaf folder). */
function getSubtreeHeight(folders: LibraryFolder[], folderId: string): number {
  const childrenByParent = new Map<string, string[]>();
  for (const f of folders) {
    if (!f.parentId) continue;
    const list = childrenByParent.get(f.parentId) ?? [];
    list.push(f.id);
    childrenByParent.set(f.parentId, list);
  }
  const visited = new Set<string>();
  const walk = (id: string): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const kids = childrenByParent.get(id);
    if (!kids || kids.length === 0) return 0;
    let maxChild = 0;
    for (const kid of kids) {
      maxChild = Math.max(maxChild, 1 + walk(kid));
    }
    return maxChild;
  };
  return walk(folderId);
}

/** True if `candidateId` is equal to `folderId` or nested inside it. */
export function isFolderDescendant(
  folders: LibraryFolder[],
  folderId: string,
  candidateId: string | null,
): boolean {
  if (!candidateId) return false;
  if (candidateId === folderId) return true;
  const byId = new Map(folders.map((f) => [f.id, f]));
  let cur = byId.get(candidateId);
  const seen = new Set<string>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    if (cur.parentId === folderId) return true;
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  return false;
}

export function canCreateSubfolder(folders: LibraryFolder[], parentId: string | null): boolean {
  if (!parentId) return true;
  return getFolderDepth(folders, parentId) + 1 < MAX_FOLDER_DEPTH;
}

export function canMoveFolder(
  folders: LibraryFolder[],
  folderId: string,
  targetParentId: string | null,
): boolean {
  const folder = folders.find((f) => f.id === folderId);
  if (!folder) return false;
  if (folder.parentId === targetParentId) return false;
  if (isFolderDescendant(folders, folderId, targetParentId)) return false;
  const targetDepth = targetParentId ? getFolderDepth(folders, targetParentId) + 1 : 0;
  const height = getSubtreeHeight(folders, folderId);
  return targetDepth + height < MAX_FOLDER_DEPTH;
}

export function createFolder(
  rawName: string,
  parentId: string | null = null,
): { ok: true; folder: LibraryFolder } | { ok: false; error: string } {
  const store = storage();
  if (!store) return { ok: false, error: "Local storage is unavailable in this browser" };
  const name = rawName.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
  if (!name) return { ok: false, error: "Folder name can't be empty" };

  const folders = listFolders();
  const validParentId = parentId && folders.some((f) => f.id === parentId) ? parentId : null;
  if (!canCreateSubfolder(folders, validParentId)) {
    return { ok: false, error: `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep` };
  }

  const now = Date.now();
  const folder: LibraryFolder = {
    id: newFolderId(),
    name,
    parentId: validParentId,
    createdAt: now,
    updatedAt: now,
  };
  writeFolders([...folders, folder]);
  return { ok: true, folder };
}

export function renameFolder(
  id: string,
  rawName: string,
): { ok: true; folder: LibraryFolder } | { ok: false; error: string } {
  const name = rawName.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
  if (!name) return { ok: false, error: "Folder name can't be empty" };
  const folders = listFolders();
  const existing = folders.find((f) => f.id === id);
  if (!existing) return { ok: false, error: "Folder not found" };
  const updated: LibraryFolder = { ...existing, name, updatedAt: Date.now() };
  writeFolders(folders.map((f) => (f.id === id ? updated : f)));
  return { ok: true, folder: updated };
}

export function moveFolder(
  id: string,
  targetParentId: string | null,
): { ok: true; folder: LibraryFolder } | { ok: false; error: string } {
  const folders = listFolders();
  const existing = folders.find((f) => f.id === id);
  if (!existing) return { ok: false, error: "Folder not found" };
  const validParent =
    targetParentId && folders.some((f) => f.id === targetParentId) ? targetParentId : null;
  if (existing.parentId === validParent) return { ok: true, folder: existing };
  if (isFolderDescendant(folders, id, validParent)) {
    return { ok: false, error: "Can't move a folder inside itself" };
  }
  if (!canMoveFolder(folders, id, validParent)) {
    return { ok: false, error: `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep` };
  }
  const updated: LibraryFolder = { ...existing, parentId: validParent, updatedAt: Date.now() };
  writeFolders(folders.map((f) => (f.id === id ? updated : f)));
  return { ok: true, folder: updated };
}

export interface DeleteFolderResult {
  folderName: string;
  movedSongs: number;
  movedFolders: number;
  targetParentId: string | null;
}

/**
 * Deletes a folder safely: child folders and songs inside it are moved up to the deleted
 * folder's parent (or root) so no songs are lost.
 */
export function deleteFolder(id: string): DeleteFolderResult | null {
  const folders = listFolders();
  const target = folders.find((f) => f.id === id);
  if (!target) return null;

  const fallbackParentId =
    target.parentId && folders.some((f) => f.id === target.parentId) ? target.parentId : null;

  let movedFolders = 0;
  const nextFolders = folders
    .filter((f) => f.id !== id)
    .map((f) => {
      if (f.parentId === id) {
        movedFolders++;
        return { ...f, parentId: fallbackParentId, updatedAt: Date.now() };
      }
      return f;
    });
  writeFolders(nextFolders);

  const entries = listSongs();
  let movedSongs = 0;
  const nextEntries = entries.map((e) => {
    if (e.folderId === id) {
      movedSongs++;
      return { ...e, folderId: fallbackParentId };
    }
    return e;
  });
  if (movedSongs > 0) writeIndex(nextEntries);

  return {
    folderName: target.name,
    movedSongs,
    movedFolders,
    targetParentId: fallbackParentId,
  };
}

// --- Sidebar UI Preferences ------------------------------------------------------------------

export function getSidebarOpen(defaultOpen: boolean): boolean {
  try {
    const raw = storage()?.getItem(SIDEBAR_OPEN_KEY);
    if (raw === "1") return true;
    if (raw === "0") return false;
    return defaultOpen;
  } catch {
    return defaultOpen;
  }
}

export function setSidebarOpen(open: boolean): void {
  try {
    storage()?.setItem(SIDEBAR_OPEN_KEY, open ? "1" : "0");
  } catch {
    // Non-fatal
  }
}

export function getOpenFolderIds(): string[] {
  try {
    const raw = storage()?.getItem(FOLDER_OPEN_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function setOpenFolderIds(ids: string[]): void {
  try {
    storage()?.setItem(FOLDER_OPEN_KEY, JSON.stringify(ids));
  } catch {
    // Non-fatal
  }
}
