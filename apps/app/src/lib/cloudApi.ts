import {
  cloudConflictResponseSchema,
  cloudSongListResponseSchema,
  cloudSongMetaSchema,
  cloudSongResponseSchema,
  sharedSongResponseSchema,
  type CloudSongMeta,
  type CloudSongResponse,
  type CloudWritableVisibility,
  type SharedSongResponse,
  type SongDocument,
} from "@strack/schema";
import { z } from "zod";

/**
 * Thin client for `/api/songs` and `/api/p`. Every call resolves to a result instead of
 * throwing, so sync code can treat "offline" as one more state.
 */

export type CloudFailure =
  /** Network down or server unreachable: try again later. */
  | { ok: false; kind: "offline" }
  /** Session gone: the user has to sign in again. */
  | { ok: false; kind: "signed-out" }
  | { ok: false; kind: "not-found" }
  | { ok: false; kind: "conflict"; current: CloudSongMeta }
  | { ok: false; kind: "rejected"; message: string };

export type CloudResult<T> = { ok: true; data: T } | CloudFailure;

async function request<T extends z.ZodType>(
  method: string,
  path: string,
  schema: T,
  body?: unknown,
): Promise<CloudResult<z.infer<T>>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, kind: "offline" };
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // Not JSON: an HTML error page from a proxy, or the dev server without the API
  }

  if (res.ok) {
    const parsed = schema.safeParse(json);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, kind: "rejected", message: "Unexpected response from the server" };
  }
  if (res.status === 401) return { ok: false, kind: "signed-out" };
  if (res.status === 404) return { ok: false, kind: "not-found" };
  if (res.status === 409) {
    const conflict = cloudConflictResponseSchema.safeParse(json);
    if (conflict.success) return { ok: false, kind: "conflict", current: conflict.data.song };
  }
  if (res.status >= 500 || json === null) return { ok: false, kind: "offline" };
  const message =
    json && typeof json === "object" && typeof (json as { error?: unknown }).error === "string"
      ? (json as { error: string }).error
      : `Request failed (${res.status})`;
  return { ok: false, kind: "rejected", message };
}

export function listCloudSongs(): Promise<CloudResult<CloudSongMeta[]>> {
  return request("GET", "/api/songs", cloudSongListResponseSchema).then((r) =>
    r.ok ? { ok: true, data: r.data.songs } : r,
  );
}

export function getCloudSong(id: string): Promise<CloudResult<CloudSongResponse>> {
  return request("GET", `/api/songs/${encodeURIComponent(id)}`, cloudSongResponseSchema);
}

export function createCloudSong(
  doc: SongDocument,
  visibility: CloudWritableVisibility,
): Promise<CloudResult<CloudSongMeta>> {
  return request("POST", "/api/songs", cloudSongMetaSchema, { doc, visibility });
}

export function updateCloudSong(
  id: string,
  doc: SongDocument,
  baseRevision: number,
): Promise<CloudResult<CloudSongMeta>> {
  return request("PUT", `/api/songs/${encodeURIComponent(id)}`, cloudSongMetaSchema, {
    doc,
    baseRevision,
  });
}

export function setCloudVisibility(
  id: string,
  visibility: CloudWritableVisibility,
): Promise<CloudResult<CloudSongMeta>> {
  return request("PATCH", `/api/songs/${encodeURIComponent(id)}`, cloudSongMetaSchema, {
    visibility,
  });
}

export function deleteCloudSong(id: string): Promise<CloudResult<unknown>> {
  return request("DELETE", `/api/songs/${encodeURIComponent(id)}`, z.unknown());
}

export function getSharedSong(id: string): Promise<CloudResult<SharedSongResponse>> {
  return request("GET", `/api/p/${encodeURIComponent(id)}`, sharedSongResponseSchema);
}

/** Public short link for a cloud song. */
export function shareUrlFor(cloudId: string): string {
  return `${window.location.origin}/p/${cloudId}`;
}
