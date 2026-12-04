import { createDb, songs, user, type SongRow } from "@strack/db";
import {
  cloudSongIdSchema,
  createCloudSongRequestSchema,
  MAX_CLOUD_SONG_BYTES,
  MAX_CLOUD_SONGS_PER_USER,
  patchCloudSongRequestSchema,
  updateCloudSongRequestSchema,
  type CloudConflictResponse,
  type CloudSongListResponse,
  type CloudSongMeta,
  type CloudSongResponse,
  type SharedSongResponse,
  type SongDocument,
} from "@strack/schema";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { z } from "zod";
import { getAuth } from "./auth";
import type { AppEnv } from "./env";

/**
 * Cloud library API. Every route here needs a signed-in user and only ever touches that
 * user's rows. The shared-link read lives in `sharedSongRoutes` (no sign-in needed).
 */

type SongsEnv = AppEnv & { Variables: { userId: string; db: ReturnType<typeof createDb> } };

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** 10 random base62 chars (≈59 bits), rejection-sampled so every char is uniform. */
function newCloudSongId(): string {
  let id = "";
  while (id.length < 10) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      // 248 = 4 × 62: bytes above it would bias the first characters
      if (byte < 248 && id.length < 10) id += BASE62[byte % 62];
    }
  }
  return id;
}

function toMeta(row: Omit<SongRow, "doc" | "ownerId">): CloudSongMeta {
  return {
    id: row.id,
    title: row.title,
    bpm: row.bpm,
    visibility: row.visibility,
    revision: row.revision,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

const metaColumns = {
  id: songs.id,
  title: songs.title,
  bpm: songs.bpm,
  visibility: songs.visibility,
  revision: songs.revision,
  createdAt: songs.createdAt,
  updatedAt: songs.updatedAt,
};

/** Serializes a validated document, or null when it is over the size cap. */
function serializeDoc(doc: SongDocument): string | null {
  const json = JSON.stringify(doc);
  return new TextEncoder().encode(json).byteLength > MAX_CLOUD_SONG_BYTES ? null : json;
}

async function readJson<T extends z.ZodType>(
  c: Context,
  schema: T,
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return { ok: false, response: c.json({ error: "Body must be JSON" }, 400) };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, response: c.json({ error: "Invalid song data" }, 400) };
  }
  return { ok: true, data: parsed.data };
}

const tooLarge = (c: Context) => c.json({ error: "Song is too large to save in the cloud" }, 413);

export const songRoutes = new Hono<SongsEnv>();

songRoutes.use("*", async (c, next) => {
  const auth = getAuth(c.env);
  if (!auth || !c.env.DB) {
    return c.json({ error: "Accounts are not available on this server" }, 503);
  }
  // Cookies are SameSite=Lax already; also refuse writes started by another site
  if (c.req.method !== "GET" && c.req.method !== "HEAD") {
    const origin = c.req.header("Origin");
    if (origin && c.env.BETTER_AUTH_URL && origin !== new URL(c.env.BETTER_AUTH_URL).origin) {
      return c.json({ error: "Forbidden" }, 403);
    }
  }
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: "Sign in to use cloud saves" }, 401);
  c.set("userId", session.user.id);
  c.set("db", createDb(c.env.DB));
  c.header("Cache-Control", "no-store");
  await next();
});

songRoutes.use(
  "*",
  bodyLimit({
    // Headroom for the JSON envelope around the document
    maxSize: MAX_CLOUD_SONG_BYTES + 16 * 1024,
    onError: tooLarge,
  }),
);

songRoutes.get("/", async (c) => {
  const rows = await c.var.db
    .select(metaColumns)
    .from(songs)
    .where(eq(songs.ownerId, c.var.userId))
    .orderBy(desc(songs.updatedAt))
    .limit(MAX_CLOUD_SONGS_PER_USER);
  const payload: CloudSongListResponse = { songs: rows.map(toMeta) };
  return c.json(payload);
});

songRoutes.post("/", async (c) => {
  const body = await readJson(c, createCloudSongRequestSchema);
  if (!body.ok) return body.response;
  const json = serializeDoc(body.data.doc);
  if (!json) return tooLarge(c);

  const [owned] = await c.var.db
    .select({ n: count() })
    .from(songs)
    .where(eq(songs.ownerId, c.var.userId));
  if ((owned?.n ?? 0) >= MAX_CLOUD_SONGS_PER_USER) {
    return c.json(
      { error: `Cloud saves are limited to ${MAX_CLOUD_SONGS_PER_USER} songs per account` },
      403,
    );
  }

  const now = new Date();
  const [row] = await c.var.db
    .insert(songs)
    .values({
      id: newCloudSongId(),
      ownerId: c.var.userId,
      title: body.data.doc.title,
      bpm: body.data.doc.bpm,
      visibility: body.data.visibility,
      revision: 1,
      doc: json,
      createdAt: now,
      updatedAt: now,
    })
    .returning(metaColumns);
  if (!row) throw new Error("Insert returned no row");
  return c.json(toMeta(row), 201);
});

songRoutes.get("/:id", async (c) => {
  const id = cloudSongIdSchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "Not found" }, 404);
  const [row] = await c.var.db
    .select()
    .from(songs)
    .where(and(eq(songs.id, id.data), eq(songs.ownerId, c.var.userId)));
  if (!row) return c.json({ error: "Not found" }, 404);
  const payload: CloudSongResponse = { song: toMeta(row), doc: JSON.parse(row.doc) };
  return c.json(payload);
});

songRoutes.put("/:id", async (c) => {
  const id = cloudSongIdSchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "Not found" }, 404);
  const body = await readJson(c, updateCloudSongRequestSchema);
  if (!body.ok) return body.response;
  const json = serializeDoc(body.data.doc);
  if (!json) return tooLarge(c);

  // Compare-and-swap on `revision`: one statement, so two devices can't both win
  const [row] = await c.var.db
    .update(songs)
    .set({
      title: body.data.doc.title,
      bpm: body.data.doc.bpm,
      doc: json,
      revision: sql`${songs.revision} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(songs.id, id.data),
        eq(songs.ownerId, c.var.userId),
        eq(songs.revision, body.data.baseRevision),
      ),
    )
    .returning(metaColumns);
  if (row) return c.json(toMeta(row));

  const [current] = await c.var.db
    .select(metaColumns)
    .from(songs)
    .where(and(eq(songs.id, id.data), eq(songs.ownerId, c.var.userId)));
  if (!current) return c.json({ error: "Not found" }, 404);
  const conflict: CloudConflictResponse = { error: "conflict", song: toMeta(current) };
  return c.json(conflict, 409);
});

songRoutes.patch("/:id", async (c) => {
  const id = cloudSongIdSchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "Not found" }, 404);
  const body = await readJson(c, patchCloudSongRequestSchema);
  if (!body.ok) return body.response;
  // Visibility is not part of the document: no revision bump, so it never causes a conflict
  const [row] = await c.var.db
    .update(songs)
    .set({ visibility: body.data.visibility })
    .where(and(eq(songs.id, id.data), eq(songs.ownerId, c.var.userId)))
    .returning(metaColumns);
  if (!row) return c.json({ error: "Not found" }, 404);
  return c.json(toMeta(row));
});

songRoutes.delete("/:id", async (c) => {
  const id = cloudSongIdSchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "Not found" }, 404);
  const deleted = await c.var.db
    .delete(songs)
    .where(and(eq(songs.id, id.data), eq(songs.ownerId, c.var.userId)))
    .returning({ id: songs.id });
  if (deleted.length === 0) return c.json({ error: "Not found" }, 404);
  return c.json({ ok: true });
});

/** `GET /api/p/:id`: anyone with the link can read unlisted/public songs; owners see private. */
export const sharedSongRoutes = new Hono<AppEnv>();

sharedSongRoutes.get("/:id", async (c) => {
  const auth = getAuth(c.env);
  if (!auth || !c.env.DB) {
    return c.json({ error: "Shared songs are not available on this server" }, 503);
  }
  const id = cloudSongIdSchema.safeParse(c.req.param("id"));
  if (!id.success) return c.json({ error: "Not found" }, 404);

  const db = createDb(c.env.DB);
  const [row] = await db
    .select({
      ...metaColumns,
      ownerId: songs.ownerId,
      doc: songs.doc,
      ownerName: user.name,
      ownerImage: user.image,
    })
    .from(songs)
    .innerJoin(user, eq(songs.ownerId, user.id))
    .where(eq(songs.id, id.data));
  const session = row ? await auth.api.getSession({ headers: c.req.raw.headers }) : null;
  const mine = Boolean(row && session?.user.id === row.ownerId);
  c.header("Cache-Control", "no-store");
  // Private songs are indistinguishable from missing ones to everyone but their owner
  if (!row || (row.visibility === "private" && !mine)) {
    return c.json({ error: "Not found" }, 404);
  }
  const payload: SharedSongResponse = {
    song: {
      id: row.id,
      title: row.title,
      visibility: row.visibility,
      revision: row.revision,
      updatedAt: row.updatedAt.getTime(),
    },
    owner: { name: row.ownerName, image: row.ownerImage },
    mine,
    doc: JSON.parse(row.doc),
  };
  return c.json(payload);
});
