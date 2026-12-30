import galleries from "../../migrations/0005_galleries.sql?raw";
import { DatabaseSync } from "node:sqlite";
import { describe, it, expect } from "vitest";
import {
  adminRole,
  checkoutD1,
  readOrders,
  readProducts,
  writeProduct,
  type DB,
  type Param,
  type Statement,
} from "@/lib/storage.server";
import { extension, imageLimit } from "@/lib/media.server";
import inquiryOnly from "../../migrations/0003_inquiries.sql?raw";
import schema from "../../migrations/0001_store.sql?raw";
import { orderSchema } from "@/lib/checkout";

function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(schema);
  sql.exec(galleries);
  sql.exec(`INSERT INTO categories VALUES('women','Women','','','[]',0);
 INSERT INTO accounts(id,email,role,salt,password_hash) VALUES('owner','owner@example.test','admin','a','b');`);
  const db: DB = {
    prepare(query: string) {
      const stmt = sql.prepare(query);
      let args: Param[] = [];
      const api: Statement = {
        bind(...params) {
          args = params;
          return api;
        },
        async run() {
          return { meta: { changes: Number(stmt.run(...args).changes) } };
        },
        async first<T>() {
          return (stmt.get(...args) as T | undefined) ?? null;
        },
        async all<T>() {
          return { results: stmt.all(...args) as T[] };
        },
      };
      return api;
    },
    batch(stmts) {
      return Promise.all(stmts.map((stmt) => stmt.run()));
    },
  };
  return { db, sql };
}
const product = {
  slug: "test",
  name: "Test ring",
  price: 25.25,
  category: "women",
  subcategory: "Rings",
  material: "Gold",
  description: "",
  image_url: "",
  active: true,
  is_new: false,
};
const input = orderSchema.parse({
  name: "Test Customer",
  phone: "+961 70 000 000",
  requestId: crypto.randomUUID(),
  notes: "Size 52",
  lines: [{ slug: "test", qty: 2, price: 1 }],
});
describe("Cloudflare shop", () => {
  it("only grants admin access to the matching user", async () => {
    const { db } = fixture();
    expect(await adminRole(db, "owner")).toBe(true);
    expect(await adminRole(db, "customer")).toBe(false);
  });
  it("saves WhatsApp inquiries with zero totals and scopes customer history", async () => {
    const { db } = fixture();
    await writeProduct(db, product, true);
    const receipt = await checkoutD1(db, input, "buyer");
    expect(receipt.total).toBe(0);
    await checkoutD1(db, input, null);
    expect(await readOrders(db, "buyer", 0)).toMatchObject([
      {
        id: receipt.id,
        status: "inquiry",
        payment: "whatsapp",
        notes: "Size 52",
        items: [{ name: "Test ring", price: 0, qty: 2 }],
      },
    ]);
    expect(await readOrders(db, "someone-else", 0)).toEqual([]);
    expect(await readOrders(db, null, 0)).toHaveLength(2);
  });
  it("resets old catalog prices and prevents nonzero inserts or updates", async () => {
    const { sql, db } = fixture();
    await writeProduct(db, product, true);
    expect(sql.prepare("SELECT price FROM products").get()).toMatchObject({ price: 0 });
    sql.exec("UPDATE products SET price=123");
    expect((await readProducts(db))[0]?.price).toBe(0);
    sql.exec(inquiryOnly);
    expect(sql.prepare("SELECT price FROM products").get()).toMatchObject({ price: 0 });
    expect(() => sql.exec("UPDATE products SET price=50")).toThrow("inquiry only");
    expect(() =>
      sql.exec(
        "INSERT INTO products SELECT 'other',name,100,category,subcategory,material,image_url,description,is_new,active,created_at FROM products",
      ),
    ).toThrow("inquiry only");
  });
  it("coalesces concurrent checkout retries but allows a fresh purchase", async () => {
    const { db } = fixture();
    await writeProduct(db, product, true);
    const checkout = { ...input, requestId: crypto.randomUUID() };
    const [a, b] = await Promise.all([
      checkoutD1(db, checkout, null),
      checkoutD1(db, checkout, null),
    ]);
    expect(a).toEqual(b);
    expect(await readOrders(db, null, 0)).toHaveLength(1);
    const again = await checkoutD1(db, { ...checkout, requestId: crypto.randomUUID() }, null);
    expect(again.id).not.toBe(a.id);
  });
  it("never publishes or sells hidden products", async () => {
    const { db } = fixture();
    await writeProduct(db, { ...product, active: false }, true);
    expect(await readProducts(db)).toHaveLength(0);
    expect(await readProducts(db, true)).toHaveLength(1);
    await expect(checkoutD1(db, input, null)).rejects.toThrow("no longer available");
    expect(await readOrders(db, null, 0)).toHaveLength(0);
  });
  it("rejects disguised HTML and oversized files", () => {
    expect(() =>
      extension(new TextEncoder().encode("<html>This is not a photo</html>").buffer),
    ).toThrow();
    expect(() => extension(new ArrayBuffer(imageLimit + 1))).toThrow();
  });
});

describe("New store setup", () => {
  it("allows customers with matching email without promoting them and enforces a single admin", async () => {
    const { db, sql } = fixture();
    const add = sql.prepare(
      "INSERT INTO accounts(id,email,role,salt,password_hash) VALUES(?,?,?,'example','example')",
    );
    add.run("shopper", "OWNER@example.test", "customer");
    expect(await adminRole(db, "shopper")).toBe(false);
    expect(() => add.run("another", "other@example.test", "admin")).toThrow();
    expect(() => add.run("dup", "owner@example.test", "customer")).toThrow();
  });
  it("revokes sessions if the account is removed", () => {
    const { sql } = fixture();
    sql.exec(
      "INSERT INTO sessions VALUES('test','owner',unixepoch()+3600); DELETE FROM accounts WHERE id='owner';",
    );
    expect(sql.prepare("SELECT * FROM sessions").all()).toHaveLength(0);
  });
});

describe("Product galleries", () => {
  it("keeps a single legacy photo and stores ten images independently of their cover", async () => {
    const { db, sql } = fixture();
    const photos = Array.from({ length: 10 }, (_, i) => "/photo-" + i + ".webp");
    await writeProduct(db, { ...product, image_url: "/old.webp" }, true);
    expect((await readProducts(db))[0]?.photos).toEqual(["/old.webp"]);
    const row = { ...product, image_url: photos[3]!, photos };
    await writeProduct(db, row, false);
    expect((await readProducts(db))[0]).toMatchObject({ photos, image_url: photos[3] });
    const reversed = photos.slice().reverse();
    await writeProduct(db, { ...row, photos: reversed }, false);
    expect((await readProducts(db, true))[0]).toMatchObject({
      photos: reversed,
      image_url: photos[3],
    });
    sql.exec("DELETE FROM products WHERE slug='test'");
    expect(sql.prepare("SELECT * FROM product_galleries").all()).toHaveLength(0);
  });
  it("rejects excess, duplicate and missing cover photos before writing", async () => {
    const { db } = fixture();
    for (const photos of [
      Array.from({ length: 11 }, (_, i) => "/" + i),
      ["/0", "/0"],
      ["/1"],
      ["/0", ""],
    ]) {
      await expect(writeProduct(db, { ...product, image_url: "/0", photos }, true)).rejects.toThrow(
        "gallery",
      );
    }
    expect(await readProducts(db)).toHaveLength(0);
  });
});
