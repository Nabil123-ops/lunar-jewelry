import store from "../../migrations/0001_store.sql?raw";
import categories from "../../migrations/0002_categories.sql?raw";
import inquiries from "../../migrations/0003_inquiries.sql?raw";
import photos from "../../migrations/0004_photos.sql?raw";
import galleries from "../../migrations/0005_galleries.sql?raw";
import type { DB } from "./storage.server";

// This baseline is only for newly provisioned databases. Use Wrangler migrations for upgrades.
const baseline = [
  ["0001_store.sql", store],
  ["0002_categories.sql", categories],
  ["0003_inquiries.sql", inquiries],
  ["0004_photos.sql", photos],
  ["0005_galleries.sql", galleries],
] as const;
const initialized = new WeakSet<DB>();

export async function initializeEmptyStore(db: DB) {
  if (initialized.has(db)) return;
  const tables = new Set(
    (
      await db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'",
        )
        .all<{ name: string }>()
    ).results.map((row) => row.name),
  );
  if (tables.has("products") && tables.has("accounts") && !tables.has("product_galleries")) {
    // Existing stores need only the additive gallery migration. Never replay catalog seeds.
    const upgrade = [db.prepare(galleries)];
    if (tables.has("d1_migrations"))
      upgrade.push(
        db.prepare("INSERT OR IGNORE INTO d1_migrations (name) VALUES ('0005_galleries.sql')"),
      );
    await db.batch(upgrade);
  } else if (!tables.size) {
    // D1 executes a batch atomically. Only one concurrent request can create the ledger.
    const statements = [
      db.prepare(`CREATE TABLE d1_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
      applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
    )`),
    ];
    for (const [name, source] of baseline) {
      // In these files only a statement's final semicolon ends a line.
      // Preserve internal semicolons in the inquiry triggers.
      for (const sql of source.trim().split(/;[ \t]*\r?\n/)) {
        if (sql.trim()) statements.push(db.prepare(sql.trim()));
      }
      statements.push(db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(name));
    }
    try {
      await db.batch(statements);
    } catch (error) {
      // A concurrent first request may already have completed the same batch.
      if (
        !(await db
          .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='accounts'")
          .first())
      )
        throw error;
    }
  }
  initialized.add(db);
}
