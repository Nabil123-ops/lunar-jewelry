import { putPhoto, getPhoto } from "@/lib/photos.server";
import { DatabaseSync } from "node:sqlite";
import { expect, it } from "vitest";
import { initializeEmptyStore } from "@/lib/initialize.server";
import type { DB, Param, Statement } from "@/lib/storage.server";

function localBinding(sql: DatabaseSync): DB {
  return {
    prepare(query) {
      let values: Param[] = [];
      const statement: Statement = {
        bind(...args) {
          values = args;
          return statement;
        },
        async first<T>() {
          return (sql.prepare(query).get(...values) as T) ?? null;
        },
        async all<T>() {
          return { results: sql.prepare(query).all(...values) as T[] };
        },
        async run() {
          return { meta: { changes: Number(sql.prepare(query).run(...values).changes) } };
        },
      };
      return statement;
    },
    async batch(statements) {
      const results = [];
      sql.exec("BEGIN");
      try {
        for (const item of statements) results.push(await item.run());
        sql.exec("COMMIT");
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
      return results;
    },
  };
}

it("sets up a fresh D1 database once and records the baseline for Wrangler", async () => {
  const sql = new DatabaseSync(":memory:");
  await initializeEmptyStore(localBinding(sql));
  expect(
    sql
      .prepare("SELECT name FROM d1_migrations ORDER BY id")
      .all()
      .map((row) => row["name"]),
  ).toEqual([
    "0001_store.sql",
    "0002_categories.sql",
    "0003_inquiries.sql",
    "0004_photos.sql",
    "0005_galleries.sql",
  ]);
  expect(sql.prepare("SELECT * FROM categories").all()).toHaveLength(5);
  expect(sql.prepare("SELECT * FROM accounts").all()).toHaveLength(0);
  expect(sql.prepare("SELECT * FROM sqlite_master WHERE type='trigger'").all()).toHaveLength(2);
  sql.exec("DELETE FROM categories WHERE id='women'");
  await initializeEmptyStore(localBinding(sql));
  expect(sql.prepare("SELECT * FROM categories").all()).toHaveLength(4);
  sql.close();
});

it("leaves an existing database alone, including one without migration records", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec("CREATE TABLE products(price REAL); INSERT INTO products VALUES(42)");
  await initializeEmptyStore(localBinding(sql));
  expect(sql.prepare("SELECT price FROM products").get()?.["price"]).toBe(42);
  expect(sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()).toHaveLength(1);
  sql.close();
});

it("keeps large D1 photos intact and deduplicates uploads on a pre-R2 store", async () => {
  const sql = new DatabaseSync(":memory:");
  const db = localBinding(sql);
  const bytes = new Uint8Array(2_100_005);
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
  await putPhoto(db, "photo", bytes.buffer);
  await putPhoto(db, "photo", bytes.buffer);
  expect(sql.prepare("SELECT count(*) AS n FROM photo_chunks").get()?.["n"]).toBe(3);
  expect(await getPhoto(db, "missing")).toBeNull();
  expect((await getPhoto(db, "photo"))?.body.equals(bytes)).toBe(true);
  sql.close();
});

it("adds galleries to an existing store without replaying old migrations", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(
    "CREATE TABLE products(slug TEXT PRIMARY KEY,image_url TEXT);CREATE TABLE accounts(id TEXT PRIMARY KEY);CREATE TABLE d1_migrations(name TEXT UNIQUE);INSERT INTO products VALUES('original','/original.webp');",
  );
  await initializeEmptyStore(localBinding(sql));
  await initializeEmptyStore(localBinding(sql));
  expect(sql.prepare("SELECT * FROM products").get()).toMatchObject({
    image_url: "/original.webp",
  });
  expect(sql.prepare("SELECT * FROM product_galleries").all()).toHaveLength(0);
  expect(sql.prepare("SELECT name FROM d1_migrations").all()).toEqual([
    { name: "0005_galleries.sql" },
  ]);
  sql.close();
});
