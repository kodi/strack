import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const songs = sqliteTable(
  "songs",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    bpm: integer("bpm").notNull().default(120),
    visibility: text("visibility", { enum: ["private", "unlisted", "public"] })
      .notNull()
      .default("private"),
    forkedFromId: text("forked_from_id"),
    payloadJson: text("payload_json").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("songs_owner_updated_idx").on(table.ownerId, table.updatedAt),
    index("songs_visibility_updated_idx").on(table.visibility, table.updatedAt),
  ],
);

export type SongRow = typeof songs.$inferSelect;
export type NewSongRow = typeof songs.$inferInsert;
