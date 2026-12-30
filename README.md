# Lunaria Jewelry

A multilingual jewelry storefront for Cloudflare Workers. The store uses React, TanStack Start, React Query and Tailwind CSS. D1 holds the catalog, accounts, sessions, wishlists, announcements and orders. The Worker serves uploaded photos from D1 or an optional private R2 bucket. No other database or authentication service is required.

WhatsApp links use **+961 76 417 909** in `src/lib/jewellery.ts`. The masthead and six-second skippable intro use the supplied Lunaria artwork. The shop supports English, French and Arabic. Admin tools are in English.

## Local preview

Use Node.js 24 and npm. All commands below run at the project root.

```sh
npm ci
npm run db:local
npx wrangler d1 execute DB --local --file=examples/demo.sql
node -e 'console.log("ADMIN_SETUP_TOKEN="+require("node:crypto").randomBytes(32).toString("hex"))' > .dev.vars
npm run build
npm run preview
```

Generate the local secret only once. Open the printed local URL. Visit `/admin` with the token from your private .dev.vars file. Use `npm run dev` for live editing. Local data remains under .wrangler. Keep .dev.vars, .wrangler and dist out of Git. The optional example script adds seven illustrative items at $0 for inquiries. Use it only on local or staging databases.

## Connect Cloudflare when ready

1. In Cloudflare Workers Builds, connect `main` to the Worker named `lunar-jewelry`. Use the repository root, Node 24, build command `npm run build` and deploy command `npx wrangler deploy`. Use a deployment token with access to this Worker and its D1 database.
2. Wrangler resolves the D1 database `lunaria-jewelry` (binding `DB`) by name and can create it during deployment. Keep this database exclusive to the store. Leave `database_id` out of the shared configuration. If provisioning is denied, check the deployment token permissions or create the named database in the same account before deploying again.
3. Open the deployed homepage. On a completely empty database the Worker initializes the first five migrations in one batch, including five categories, and records them in `d1_migrations`. No sample products, accounts or orders are added. Existing stores keep their catalog and accounts. The Worker adds the missing gallery table with migration 0005 without reseeding the store.
4. For an existing database or future upgrades, use `npx wrangler login` and `npx wrangler whoami` to check the account, then run `npm run db:remote` after checking the database name. Back up old catalog prices before applying migration 0003. It sets them to $0 and rejects future nonzero prices. Historical orders remain intact. Keep preview builds separate from production data and secrets.
5. Set a **secret** called `ADMIN_SETUP_TOKEN` under the Worker's settings. Generate a unique value with `openssl rand -hex 32` and keep it private. Save and deploy the secret. You can also use `npx wrangler secret put ADMIN_SETUP_TOKEN` after the first deploy.
6. Visit `https://your-worker-host/admin`. Enter the token, your chosen email and a unique password of 12 to 128 characters. Click **Create admin**. Remove the setup secret after success and verify you can sign in again at `/admin`. A database constraint permits only one owner. Customer registration at `/auth` cannot grant admin access.

## Photo storage

The default build requires D1 only. Uploads share the database storage quota with orders and accounts. D1 stores the bytes in base64 chunks, which adds about one third to their size. Prefer optimized WebP photos and use R2 for a growing catalog. The first upload creates the photo table on older stores if needed.

To use R2, create a private bucket such as `lunaria-jewelry-images` in the Worker’s account. Check the deploy token’s R2 permissions and set `LUNARIA_R2_BUCKET` to the exact bucket name in **Workers Builds** as a build variable. Rebuild and deploy. Vite adds the `IMAGES` binding, and `/admin/storage` shows the active backend. Leave the variable unset if no bucket is available. For a local test, run `LUNARIA_R2_BUCKET=lunaria-jewelry-images npm run build` and then `npm run preview`.

New uploads go to the configured bucket. D1 images remain readable at their existing URLs and continue to use database space. Keep the same bucket bound once store photos are in R2. Changing or removing it makes those photos unavailable.

## Manage the store

- In **Storage** check the active photo destination. In **Categories**, edit existing groups or add a category and subcategories.
- In **Products**, click **Add product**, set a name, category, material and description, and choose up to ten JPEG, PNG or WebP photos. You can select multiple files, drop them onto the upload area, or add an HTTPS image link. The browser optimizes files up to 32 MB each to a maximum 2,048 px on the long side and 8 MB per upload. External links keep their original size. Select **Visible in shop** to publish and use the new-arrival option to feature a piece. Save. Uploaded file URLs are publicly readable through the storefront. Upload only public catalog photography.
- Drag photos to reorder, use the numbered grip on mobile, or use the arrow buttons. Select a star to set the cover independently of the order. Removing the cover selects the first remaining photo. Click **Save** to publish. Removing a photo from the gallery leaves the underlying file intact for other products that share it.
- On the product page, swipe or select a thumbnail. Tap the main photo to open the full-screen viewer. Pinch or use the zoom buttons, drag to pan, and double-tap to zoom or reset. Quick View also supports swiping and zooming.
- Open **Settings** to edit the announcement or change the admin password. Changing the password signs out all admin sessions. Review the photography, gold purity, packaging, delivery and payment copy with the store owner. The campaign photos are illustrations. Replace them with accurate inventory imagery before promoting the store.
- Products display **$0 · Inquire**. The shop takes no payments. A guest or signed-in customer can inquire about a single piece or the contents of their bag. Submitting their details saves an inquiry in D1 and opens a WhatsApp draft. The customer still needs to tap **Send** in WhatsApp.
- Open `/admin/orders` to see saved requests, match their references with incoming messages, reply to customers and update status. A saved inquiry alone does not confirm that the customer sent a WhatsApp message. Other owner pages are `/admin/products`, `/admin/categories`, `/admin/settings` and `/admin/storage`.
- The footer and contact page use the Google location link and Instagram profile configured in `src/components/site/BoutiqueLinks.tsx`.
- Test a real browser sign-in, a product upload, buyer checkout, and owner order review on the deployed host before launch. Password sign-in requires HTTPS and Web Crypto. The browser performs PBKDF2-SHA256 with 600,000 iterations and derives a client key. The Worker verifies its digest, upgrades older records at successful login and issues an HttpOnly session cookie. Never log request bodies or client keys. Existing owners do not need to reimport their SQL. Customer accounts use email as an identifier and have no email verification or self-service password reset.
- Use a custom domain for production and leave the bucket private. Static assets use the Workers assets binding and public/_headers. Uploaded photos get content-based URLs, ETags, and a one-year immutable lifetime. The X-LJ-Cache response header identifies Worker cache hits. Never cache account, checkout, admin or server-function responses with a broad cache rule. Configure abuse controls for login and guest checkout on the production domain.

## Verification

```sh
npm run check
npm test
npm run build
npx wrangler deploy --dry-run
```

[Cloudflare TanStack Start guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)
