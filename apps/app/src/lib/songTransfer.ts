import { songDocumentSchema, type SongDocument } from "@strack/schema";

/**
 * Song interop without a server: `.strack.json` files and URL-hash share links.
 * Everything here is validated against `songDocumentSchema` before it reaches the workspace.
 */

export type ParseResult = { ok: true; song: SongDocument } | { ok: false; error: string };

export const SONG_FILE_EXTENSION = ".strack.json";
const HASH_PARAM = "song";

function describeValidationError(error: {
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>;
}): string {
  const issue = error.issues[0];
  if (!issue) return "Not a valid Strack song";
  const path = issue.path.map(String).join(".");
  return path ? `Invalid song: ${path} — ${issue.message}` : `Invalid song: ${issue.message}`;
}

export function parseSongJson(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "File is not valid JSON" };
  }
  const result = songDocumentSchema.safeParse(data);
  if (!result.success) {
    return { ok: false, error: describeValidationError(result.error) };
  }
  return { ok: true, song: result.data };
}

export function songFileName(song: SongDocument): string {
  const slug =
    song.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "song";
  return `${slug}${SONG_FILE_EXTENSION}`;
}

export function downloadTextFile(fileName: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a tick to start the download before revoking
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadSongFile(song: SongDocument): void {
  downloadTextFile(songFileName(song), `${JSON.stringify(song, null, 2)}\n`, "application/json");
}

// --- URL-hash sharing -------------------------------------------------------------------------
// Format: `#song=z.<base64url(deflate-raw(json))>` (or `b.<base64url(json)>` where
// CompressionStream is unavailable). The whole song lives in the fragment, which browsers never
// send to the server, so sharing needs no backend and leaks nothing to strack.fm.

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pipeThrough(
  bytes: Uint8Array<ArrayBuffer>,
  transform: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const canCompress = () =>
  typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

export async function encodeSongForHash(song: SongDocument): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(song));
  if (canCompress()) {
    const packed = await pipeThrough(json, new CompressionStream("deflate-raw"));
    return `${HASH_PARAM}=z.${bytesToBase64Url(packed)}`;
  }
  return `${HASH_PARAM}=b.${bytesToBase64Url(json)}`;
}

export async function buildShareUrl(song: SongDocument): Promise<string> {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#${await encodeSongForHash(song)}`;
}

/** Extracts the encoded payload from a location hash, or null if it is not a share link. */
export function readShareHash(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const value = params.get(HASH_PARAM);
  return value && value.length > 2 ? value : null;
}

export async function decodeSongFromHash(payload: string): Promise<ParseResult> {
  try {
    const [format, data = ""] = [payload.slice(0, 1), payload.slice(2)];
    let bytes = base64UrlToBytes(data);
    if (format === "z") {
      if (!canCompress()) {
        return { ok: false, error: "This browser cannot open compressed share links" };
      }
      bytes = await pipeThrough(bytes, new DecompressionStream("deflate-raw"));
    } else if (format !== "b") {
      return { ok: false, error: "Unknown share link format" };
    }
    return parseSongJson(new TextDecoder().decode(bytes));
  } catch {
    return { ok: false, error: "Share link is damaged or incomplete" };
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
