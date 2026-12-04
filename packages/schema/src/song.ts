import { z } from "zod";

export const quantizeCyclesSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(4),
]);

export type QuantizeCycles = z.infer<typeof quantizeCyclesSchema>;

export const songVisibilitySchema = z.enum(["private", "unlisted", "public"]);

export type SongVisibility = z.infer<typeof songVisibilitySchema>;

export const channelStripSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(32),
  color: z.string().min(1),
  orbit: z.number().int().min(0).max(31),
  muted: z.boolean().default(false),
  solo: z.boolean().default(false),
  gain: z.number().min(0).max(2).default(1),
  lpf: z.number().min(20).max(20000).default(20000),
  /** Resonance (Q) of the channel low-pass, as Strudel's `lpq`. 1 = superdough's default. */
  lpq: z.number().min(0).max(50).default(1),
  pan: z.number().min(0).max(1).default(0.5),
  activeSceneId: z.string().min(1).nullable().default(null),
});

export type ChannelStrip = z.infer<typeof channelStripSchema>;

export const sceneRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(32),
});

export type SceneRow = z.infer<typeof sceneRowSchema>;

export const songDocumentSchema = z.object({
  version: z.literal(1),
  id: z.string().min(1),
  title: z.string().min(1).max(100),
  bpm: z.number().min(20).max(300).default(120),
  quantize: quantizeCyclesSchema.default(1),
  /** Master bus gain (linear, applied on the final output stage). 1 = 0 dB, 2 ≈ +6 dB. */
  masterGain: z.number().min(0).max(2).default(1),
  globalCode: z.string().default(""),
  /**
   * Optional "mixer as code" block: `mixer({ drums: { gain: -5.2 } })` in dB / -1..1 / Hz.
   * Empty means "derived from the strips". Kept in sync with the GUI strips in both directions.
   */
  mixerCode: z.string().default(""),
  channels: z.array(channelStripSchema).min(1).max(16),
  scenes: z.array(sceneRowSchema).min(1).max(32),
  /** Pattern source code keyed by `${channelId}:${sceneId}` */
  cells: z.record(z.string(), z.string()),
});

export type SongDocument = z.infer<typeof songDocumentSchema>;

export function cellKey(channelId: string, sceneId: string): string {
  return `${channelId}:${sceneId}`;
}

export const libraryFolderSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(48),
  parentId: z.string().min(1).nullable().default(null),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export type LibraryFolder = z.infer<typeof libraryFolderSchema>;

export const healthResponseSchema = z.object({
  ok: z.literal(true),
  service: z.literal("strack"),
  domain: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

// --- Accounts (optional) --------------------------------------------------------------------

/** Better Auth social provider ids. `twitter` is X. */
export const authProviderIdSchema = z.enum(["github", "twitter"]);

export type AuthProviderId = z.infer<typeof authProviderIdSchema>;

export const appConfigResponseSchema = z.object({
  auth: z.object({
    /** False when the server has no auth secrets/database: the app stays local-only. */
    enabled: z.boolean(),
    providers: z.array(authProviderIdSchema),
  }),
});

export type AppConfigResponse = z.infer<typeof appConfigResponseSchema>;
