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
import schema from "../../migrations/0001_store.sql?raw";
import { orderSchema } from "@/lib/checkout";

function fixture() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(schema);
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
  contact: { kind: "email", value: "test@example.test" },
  destination: "lebanon",
  city: "Beirut",
  address: "Example Street",
  payment: "whish_money",
  lines: [{ slug: "test", qty: 2, price: 1 }],
});
describe("Cloudflare shop", () => {
  it("only grants admin access to the matching user", async () => {
    const { db } = fixture();
    expect(await adminRole(db, "owner")).toBe(true);
    expect(await adminRole(db, "customer")).toBe(false);
  });
  it("charges the D1 price, stores the items and limits order history by customer", async () => {
    const { db } = fixture();
    await writeProduct(db, product, true);
    const receipt = await checkoutD1(db, input, "buyer");
    expect(receipt.total).toBe(50.5);
    await checkoutD1(db, { ...input, payment: "cash_on_delivery" }, null);
    expect(await readOrders(db, "buyer", 0)).toMatchObject([
      { id: receipt.id, status: "awaiting payment", items: [{ price: 25.25, qty: 2 }] },
    ]);
    expect(await readOrders(db, "someone-else", 0)).toEqual([]);
    expect(await readOrders(db, null, 0)).toHaveLength(2);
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
