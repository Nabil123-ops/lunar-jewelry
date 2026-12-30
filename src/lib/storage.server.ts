import { createHash } from "node:crypto";
import { env } from "cloudflare:workers";
import { checkGallery } from "./gallery";
import type { Product, ShopCategory } from "./catalog";

export type Order = {
  id: string;
  user_id: string | null;
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  items: { slug: string; name: string; price: number; qty: number }[];
  total: number;
  payment: string;
  status: string;
  created_at: string;
};
export type Param = string | number | null;
export interface Statement {
  bind(...values: Param[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}
export interface DB {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown[]>;
}
export interface Images {
  put(
    key: string,
    body: ArrayBuffer,
    options: { httpMetadata: { contentType: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> } | null>;
}
export type Bindings = { DB: DB; IMAGES?: Images; ADMIN_SETUP_TOKEN?: string };
export function bindings() {
  return env as unknown as Bindings;
}
export function requireBindings() {
  const { DB: db, IMAGES: images } = bindings();
  if (!db) throw new Error("Connect the DB binding.");
  return { db, images };
}
export function store() {
  return requireBindings().db;
}
export async function adminRole(db: DB, userId: string) {
  return !!(await db
    .prepare("SELECT 1 FROM accounts WHERE id=? AND role='admin'")
    .bind(userId)
    .first());
}

export async function readProducts(db: DB, admin = false) {
  const { results } = await db
    .prepare(
      "SELECT p.*,g.urls FROM products p LEFT JOIN product_galleries g ON g.slug=p.slug " +
        (admin ? "" : "WHERE active=1 ") +
        "ORDER BY p.created_at DESC,p.slug",
    )
    .all<Product & { urls: string | null }>();
  return results.map(({ urls, ...p }) => {
    const gallery: string[] = urls ? JSON.parse(urls) : [];
    const photos = gallery.includes(p.image_url) ? gallery : p.image_url ? [p.image_url] : [];
    return { ...p, photos, price: 0, active: !!p.active, is_new: !!p.is_new };
  });
}
export async function readCategories(db: DB): Promise<ShopCategory[]> {
  const { results } = await db
    .prepare("SELECT id,label,image,blurb,subs FROM categories ORDER BY position,id")
    .all<Omit<ShopCategory, "subs"> & { subs: string }>();
  return results.map((c) => ({ ...c, subs: JSON.parse(c.subs) as string[] }));
}
export async function readOrders(db: DB, userId: string | null, offset: number) {
  const statement =
    userId === null
      ? db
          .prepare("SELECT * FROM orders ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET ?")
          .bind(offset)
      : db
          .prepare(
            "SELECT * FROM orders WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET ?",
          )
          .bind(userId, offset);
  const { results } = await statement.all<Omit<Order, "items"> & { items: string }>();
  return results.map((o) => ({ ...o, items: JSON.parse(o.items) as Order["items"] }));
}
export async function writeProduct(db: DB, p: Product, create: boolean) {
  const values = [
    p.name,
    0,
    p.category,
    p.subcategory,
    p.material,
    p.image_url,
    p.description,
    +p.is_new,
    +p.active,
    p.slug,
  ];
  const stmt = create
    ? db
        .prepare(
          "INSERT INTO products(name,price,category,subcategory,material,image_url,description,is_new,active,slug,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        )
        .bind(...values, new Date().toISOString())
    : db
        .prepare(
          "UPDATE products SET name=?,price=?,category=?,subcategory=?,material=?,image_url=?,description=?,is_new=?,active=? WHERE slug=?",
        )
        .bind(...values);
  if (!checkGallery(p)) throw new Error("Invalid product gallery.");
  if (!p.photos) return requireChange(stmt);
  // Commit the ordered gallery and the shop cover in the same transaction.
  const [result] = await db.batch([
    stmt,
    db
      .prepare(
        "INSERT INTO product_galleries(slug,urls) SELECT slug,? FROM products WHERE slug=? ON CONFLICT(slug) DO UPDATE SET urls=excluded.urls",
      )
      .bind(JSON.stringify(p.photos), p.slug),
  ]);
  if (!(result as { meta: { changes: number } }).meta.changes)
    throw new Error("Product no longer exists.");
}
export async function requireChange(stmt: Statement) {
  if (!(await stmt.run()).meta.changes) throw new Error("Record not found. Refresh and try again.");
}

export async function checkoutD1(
  db: DB,
  data: import("./checkout").OrderInput,
  userId: string | null,
) {
  // The same checkout retry has one primary key, including concurrent submissions.
  const id =
    "LJ-" +
    createHash("sha256")
      .update(JSON.stringify([userId, data]))
      .digest("hex")
      .slice(0, 24)
      .toUpperCase();
  const receipt = async () => {
    const row = await db
      .prepare("SELECT items FROM orders WHERE id=? AND user_id IS ? AND payment='whatsapp'")
      .bind(id, userId)
      .first<{ items: string }>();
    return row ? { id, items: JSON.parse(row.items) as Order["items"], total: 0 } : null;
  };
  const existing = await receipt();
  if (existing) return existing;
  const unique = [...new Set(data.lines.map((l) => l.slug))];
  if (unique.length !== data.lines.length) throw new Error("A piece appears twice in your bag.");
  const placeholders = unique.map(() => "?").join(",");
  const { results } = await db
    .prepare("SELECT slug,name FROM products WHERE active=1 AND slug IN (" + placeholders + ")")
    .bind(...unique)
    .all<{ slug: string; name: string }>();
  const items = data.lines.map(({ slug, qty }) => {
    const product = results.find((p) => p.slug === slug);
    if (!product) throw new Error("A piece is no longer available.");
    return { slug, name: product.name, qty, price: 0 };
  });
  const guards = items.map(() => "(slug=? AND name=?)").join(" OR ");
  const result = await db
    .prepare(
      `INSERT INTO orders(id,user_id,name,phone,city,address,notes,items,total,payment,status,created_at)
 SELECT ?,?,?,?,'','',?,?,0,'whatsapp','inquiry',? WHERE (SELECT COUNT(*) FROM products WHERE active=1 AND (${guards}))=? ON CONFLICT(id) DO NOTHING`,
    )
    .bind(
      id,
      userId,
      data.name,
      data.phone,
      data.notes,
      JSON.stringify(items),
      new Date().toISOString(),
      ...items.flatMap((i) => [i.slug, i.name]),
      items.length,
    )
    .run();
  if (!result.meta.changes) {
    const prior = await receipt();
    if (prior) return prior;
    throw new Error("The collection changed. Refresh your bag and try again.");
  }
  return { id, total: 0, items };
}
