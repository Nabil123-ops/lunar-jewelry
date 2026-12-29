import { Buffer } from "node:buffer";
import schema from "../../migrations/0004_photos.sql?raw";
import type { DB } from "./storage.server";

// Each base64 value is at most 1 MiB, leaving room under D1's 2 MB row limit.
const chunkBytes = 768 * 1024;

export async function putPhoto(db: DB, key: string, bytes: ArrayBuffer) {
  // This also supports stores that were initialized before migration 0004.
  const statements = [db.prepare(schema)];
  const data = Buffer.from(bytes);
  for (let offset = 0; offset < data.length; offset += chunkBytes) {
    statements.push(
      db
        .prepare(
          "INSERT INTO photo_chunks(image_key,part,content) VALUES(?,?,?) ON CONFLICT(image_key,part) DO NOTHING",
        )
        .bind(
          key,
          offset / chunkBytes,
          data.subarray(offset, offset + chunkBytes).toString("base64"),
        ),
    );
  }
  await db.batch(statements);
}

export async function getPhoto(db: DB, key: string) {
  const { results } = await db
    .prepare("SELECT content FROM photo_chunks WHERE image_key=? ORDER BY part")
    .bind(key)
    .all<{ content: string }>();
  if (!results.length) return null;
  return { body: Buffer.from(results.map((row) => row.content).join(""), "base64") };
}
