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
  ).toEqual(["0001_store.sql", "0002_categories.sql", "0003_inquiries.sql"]);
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
