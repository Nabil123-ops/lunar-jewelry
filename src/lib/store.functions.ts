import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkGallery, maxPhotos } from "./gallery";
import { requireShopAuth } from "./shop-auth";
const owner = createMiddleware({ type: "function" })
  .middleware([requireShopAuth])
  .server(async ({ context, next }) => {
    const { store, adminRole } = await import("./storage.server");
    const db = store();
    if (!(await adminRole(db, context.userId))) throw new Error("Owner access required.");
    return next({ context: { db } });
  });

export const catalogProducts = createServerFn({ method: "GET" }).handler(async () => {
  const { store, readProducts } = await import("./storage.server");
  return readProducts(store());
});
export const shopInfo = createServerFn({ method: "GET" }).handler(async () => {
  const { store, readCategories } = await import("./storage.server");
  const db = store();
  const [categories, bar] = await Promise.all([
    readCategories(db),
    db
      .prepare("SELECT value FROM site_settings WHERE key='announcement'")
      .first<{ value: string }>(),
  ]);
  return { categories, announcement: bar?.value ?? "" };
});
export const wishlistItems = createServerFn({ method: "POST" })
  .middleware([requireShopAuth])
  .handler(async ({ context }) => {
    const { store } = await import("./storage.server");
    const db = store();
    return (
      await db
        .prepare("SELECT product_slug FROM wishlists WHERE user_id=?")
        .bind(context.userId)
        .all<{ product_slug: string }>()
    ).results.map((x) => x.product_slug);
  });
const slug = z.string().min(1).max(100);
export const saveWishlist = createServerFn({ method: "POST" })
  .middleware([requireShopAuth])
  .validator((v: unknown) => z.object({ slug, save: z.boolean() }).parse(v))
  .handler(async ({ data, context }) => {
    const { store } = await import("./storage.server");
    const db = store();
    const uid = context.userId;
    if (data.save)
      await db
        .prepare(
          "INSERT OR IGNORE INTO wishlists(user_id,product_slug,created_at) SELECT ?,slug,? FROM products WHERE slug=? AND active=1",
        )
        .bind(uid, new Date().toISOString(), data.slug)
        .run();
    else
      await db
        .prepare("DELETE FROM wishlists WHERE user_id=? AND product_slug=?")
        .bind(uid, data.slug)
        .run();
  });

const page = (v: unknown) => z.number().int().nonnegative().parse(v);
export const accountOrders = createServerFn({ method: "POST" })
  .middleware([requireShopAuth])
  .validator(page)
  .handler(async ({ context, data: offset }) => {
    const { store, readOrders } = await import("./storage.server");
    const db = store();
    return (await readOrders(db, context.userId, offset)).map(
      ({ id, total, payment, status, created_at }) => ({
        id,
        total,
        payment,
        status,
        created_at,
      }),
    );
  });
export const adminOrders = createServerFn({ method: "POST" })
  .middleware([owner])
  .validator(page)
  .handler(async ({ context, data: offset }) => {
    return (await import("./storage.server")).readOrders(context.db, null, offset);
  });

export const statuses = [
  "inquiry",
  "contacted",
  "new",
  "awaiting payment",
  "confirmed",
  "out for delivery",
  "delivered",
  "cancelled",
] as const;
const photo = z
  .string()
  .max(2048)
  .refine(
    (s) => !s || /^\/(?![/\\])/.test(s) || /^https:\/\//i.test(s),
    "Use an HTTPS link or uploaded image.",
  );
const product = z
  .object({
    slug,
    name: z.string().trim().min(1).max(240),
    category: slug,
    subcategory: z.string().max(200),
    description: z.string().max(10000),
    image_url: photo,
    photos: z.array(photo).max(maxPhotos).optional(),
    material: z.string().max(300),
    price: z.literal(0),
    is_new: z.boolean(),
    active: z.boolean(),
  })
  .refine(checkGallery, "Choose a cover from up to ten distinct photos.");
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status"), id: slug, status: z.enum(statuses) }),
  z.object({ action: z.literal("save"), create: z.boolean(), product }),
  z.object({ action: z.literal("remove"), slug }),
  z.object({ action: z.literal("announcement"), value: z.string().max(500) }),
  z.object({
    action: z.literal("category"),
    category: z.object({
      id: z.string().regex(/^[a-z0-9-]{1,60}$/),
      label: z.string().trim().min(1).max(100),
      blurb: z.string().max(500),
      image: photo,
      subs: z.array(z.string().trim().min(1).max(200)).max(150),
    }),
  }),
]);
export const adminProducts = createServerFn({ method: "POST" })
  .middleware([owner])
  .handler(async ({ context }) => {
    return (await import("./storage.server")).readProducts(context.db, true);
  });
export type ShopChange = z.input<typeof mutation>;
export const editShop = createServerFn({ method: "POST" })
  .middleware([owner])
  .validator((input: unknown) => mutation.parse(input))
  .handler(async ({ data, context }) => {
    const { requireChange, writeProduct } = await import("./storage.server");
    const { db } = context;
    switch (data.action) {
      case "status":
        return requireChange(
          db.prepare("UPDATE orders SET status=? WHERE id=?").bind(data.status, data.id),
        );
      case "save":
        return writeProduct(db, data.product, data.create);
      case "remove":
        return requireChange(db.prepare("DELETE FROM products WHERE slug=?").bind(data.slug));
      case "announcement":
        return requireChange(
          db
            .prepare(
              "INSERT INTO site_settings(key,value) VALUES('announcement',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            )
            .bind(data.value),
        );
      case "category": {
        const c = data.category;
        return requireChange(
          db
            .prepare(
              "INSERT INTO categories(id,label,blurb,image,subs,position) VALUES(?,?,?,?,?,(SELECT COALESCE(MAX(position),-1)+1 FROM categories)) ON CONFLICT(id) DO UPDATE SET label=excluded.label,blurb=excluded.blurb,image=excluded.image,subs=excluded.subs",
            )
            .bind(c.id, c.label, c.blurb, c.image, JSON.stringify(c.subs)),
        );
      }
    }
  });
export const uploadImage = createServerFn({ method: "POST" })
  .middleware([owner])
  .validator((v: unknown) => {
    if (!(v instanceof FormData)) throw new Error("Choose an image.");
    return v;
  })
  .handler(async ({ data }) => {
    const file = data.get("image");
    const { saveImage, imageLimit } = await import("./media.server");
    if (!file || typeof file === "string" || file.size > imageLimit)
      throw new Error("Choose an image up to 8 MB.");
    return saveImage(await file.arrayBuffer());
  });
export const storageStatus = createServerFn({ method: "POST" })
  .middleware([owner])
  .handler(async () => {
    const { requireBindings } = await import("./storage.server");
    const { db, images } = requireBindings();
    await db.prepare("SELECT 1 FROM accounts LIMIT 1").first();
    await images?.get("health-check/missing");
    return { mode: "d1", photos: images ? "R2" : "D1" };
  });
