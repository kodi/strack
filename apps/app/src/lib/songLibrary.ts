import { songDocumentSchema, type SongDocument } from "@strack/schema";

/**
 * Local-first song library on `localStorage`.
 *
 * Layout (all keys prefixed `strack:`):
 * - `strack:library`        → LibraryEntry[] index (metadata only, cheap to list)
 * - `strack:song:<id>`      → full SongDocument JSON
 * - `strack:current`        → id of the song open in the workspace
 *
 * Every read is validated with `songDocumentSchema`; corrupt entries are skipped, never thrown.
 */

const INDEX_KEY = "strack:library";
const CURRENT_KEY = "strack:current";
const SONG_PREFIX = "strack:song:";

export interface LibraryEntry {
  id: string;
  title: string;
  bpm: number;
  channels: number;
  scenes: number;
  createdAt: number;
  updatedAt: number;
}

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    // Access can throw (privacy mode / disabled storage)
    return null;
  }
}

export function newSongId(): string {
  const rand =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `song-${Date.now().toString(36)}-${rand}`;
}

function isLibraryEntry(value: unknown): value is LibraryEntry {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.updatedAt === "number" &&
    typeof v.createdAt === "number"
  );
}

export function listSongs(): LibraryEntry[] {
  const store = storage();
  if (!store) return [];
  try {
    const raw = store.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLibraryEntry).sort((a, b) => b.updatedAt - a.updatedAt);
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

/**
 * Writes a song and refreshes its index entry. Throws on quota / storage errors so the
 * caller can tell the user their work is not being saved.
 */
export function saveSong(song: SongDocument): LibraryEntry {
  const store = storage();
  if (!store) {
    throw new Error("Local storage is unavailable in this browser");
  }
  const now = Date.now();
  const entries = listSongs();
  const existing = entries.find((e) => e.id === song.id);
  const entry: LibraryEntry = {
    id: song.id,
    title: song.title,
    bpm: song.bpm,
    channels: song.channels.length,
    scenes: song.scenes.length,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  store.setItem(SONG_PREFIX + song.id, JSON.stringify(song));
  writeIndex([entry, ...entries.filter((e) => e.id !== song.id)]);
  return entry;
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
