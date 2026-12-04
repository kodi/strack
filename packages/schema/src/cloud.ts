import { z } from "zod";
import { songDocumentSchema, songVisibilitySchema } from "./song";

/**
 * Cloud library contracts (`/api/songs`, `/api/p/:id`). Local storage stays the source of
 * truth on each device; these describe the server copy of songs their owner marked CLOUD.
 */

/** Serialized SongDocument size cap, in UTF-8 bytes. Well below D1's 2 MB row limit. */
export const MAX_CLOUD_SONG_BYTES = 1024 * 1024;

/** Cloud songs one account may keep. */
export const MAX_CLOUD_SONGS_PER_USER = 500;

/** Short base62 server id; doubles as the share id in `/p/:id`. */
export const cloudSongIdSchema = z.string().regex(/^[0-9A-Za-z]{10}$/);

/** Visibility a client may set. `public` (listed in a gallery) is reserved for later. */
export const cloudWritableVisibilitySchema = z.enum(["private", "unlisted"]);

export type CloudWritableVisibility = z.infer<typeof cloudWritableVisibilitySchema>;

export const cloudSongMetaSchema = z.object({
  id: cloudSongIdSchema,
  title: z.string(),
  bpm: z.number(),
  visibility: songVisibilitySchema,
  revision: z.number().int().min(1),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type CloudSongMeta = z.infer<typeof cloudSongMetaSchema>;

export const cloudSongListResponseSchema = z.object({
  songs: z.array(cloudSongMetaSchema),
});

export type CloudSongListResponse = z.infer<typeof cloudSongListResponseSchema>;

export const cloudSongResponseSchema = z.object({
  song: cloudSongMetaSchema,
  doc: songDocumentSchema,
});

export type CloudSongResponse = z.infer<typeof cloudSongResponseSchema>;

export const createCloudSongRequestSchema = z.object({
  doc: songDocumentSchema,
  visibility: cloudWritableVisibilitySchema.default("private"),
});

export type CreateCloudSongRequest = z.input<typeof createCloudSongRequestSchema>;

export const updateCloudSongRequestSchema = z.object({
  doc: songDocumentSchema,
  /** The revision this edit started from. A newer server revision answers 409. */
  baseRevision: z.number().int().min(1),
});

export type UpdateCloudSongRequest = z.infer<typeof updateCloudSongRequestSchema>;

export const patchCloudSongRequestSchema = z.object({
  visibility: cloudWritableVisibilitySchema,
});

export type PatchCloudSongRequest = z.infer<typeof patchCloudSongRequestSchema>;

/** 409 body: the server copy moved on since `baseRevision`. */
export const cloudConflictResponseSchema = z.object({
  error: z.literal("conflict"),
  song: cloudSongMetaSchema,
});

export type CloudConflictResponse = z.infer<typeof cloudConflictResponseSchema>;

/** `GET /api/p/:id`: a song shared by link (unlisted/public), or the caller's own. */
export const sharedSongResponseSchema = z.object({
  song: cloudSongMetaSchema.pick({
    id: true,
    title: true,
    visibility: true,
    revision: true,
    updatedAt: true,
  }),
  owner: z.object({
    name: z.string(),
    image: z.string().nullable(),
  }),
  /** True when the signed-in caller owns it. */
  mine: z.boolean(),
  doc: songDocumentSchema,
});

export type SharedSongResponse = z.infer<typeof sharedSongResponseSchema>;
