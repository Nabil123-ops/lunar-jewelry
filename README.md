# Lunaria Jewelry

A multilingual jewelry storefront for Cloudflare Workers. The store uses React, TanStack Start, React Query and Tailwind CSS. D1 holds the catalog, accounts, sessions, wishlists, announcements and orders. The Worker serves uploaded photos from a private R2 bucket. No other database or authentication service is required.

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

1. Sign in with `npx wrangler login` and check the target account with `npx wrangler whoami`. Use a new D1 database and private R2 bucket exclusively for this store. Enable R2 on the intended account before creating the bucket.
2. Create the resources with the following commands, or create them with the same names in the dashboard.

```sh
npx wrangler d1 create lunaria-jewelry
npx wrangler r2 bucket create lunaria-jewelry-images
```

3. Replace the all-zero database ID in `wrangler.jsonc` with the new D1 UUID. If you chose other names, update the matching resource names. Keep the bindings `DB` and `IMAGES`. Commit the configuration before connecting the repository. Never put an API token, password or setup secret in the configuration.
4. Run `npm run db:remote` after verifying the target. The migrations create the tables and five categories. On an existing store, migration 0003 sets all catalog prices to $0 and rejects future nonzero prices. Back up any old catalog prices you want to keep before applying it. Historical orders remain intact. Production starts without example products, accounts or orders.
5. In Workers Builds, connect the repository to a Worker named `lunaria-jewelry` on branch `main`. Use the repository root, Node 24, build command `npm run build`, and deploy command `npm run deploy`. For a manual deployment instead, use the same two commands locally after installing dependencies. Keep preview builds separate from production data and secrets.
6. Set a **secret** called `ADMIN_SETUP_TOKEN` under the Worker's settings. Generate a unique value with `openssl rand -hex 32` and keep it private. Save and deploy the secret. You can also use `npx wrangler secret put ADMIN_SETUP_TOKEN` after the first deploy.
7. Visit `https://your-worker-host/admin`. Enter the token, your chosen email and a unique password of 12 to 128 characters. Click **Create admin**. Remove the setup secret after success and verify you can sign in again at `/admin`. A database constraint permits only one owner. Customer registration at `/auth` cannot grant admin access.

## Manage the store

- In **Storage** check D1 and R2. In **Categories**, edit existing groups or add a category and subcategories.
- In **Products**, click **Add product**, set a name, category, material and description, and upload a JPEG, PNG or WebP up to 8 MB. Select **Visible in shop** to publish and use the new-arrival option to feature a piece. Save. Uploaded file URLs are publicly readable through the storefront. Upload only public catalog photography.
- Edit **Announcement** to set the top bar. Review the photography, gold purity, packaging, delivery and payment copy with the store owner. The campaign photos are illustrations. Replace them with accurate inventory imagery before promoting the store.
- Products display **$0 · Inquire**. The shop takes no payments. A guest or signed-in customer can inquire about a single piece or the contents of their bag. Submitting their details saves an inquiry in D1 and opens a WhatsApp draft. The customer still needs to tap **Send** in WhatsApp.
- Open `/admin/orders` to see saved requests, match their references with incoming messages, reply to customers and update status. A saved inquiry alone does not confirm that the customer sent a WhatsApp message. Other owner pages are `/admin/products`, `/admin/categories`, `/admin/settings` and `/admin/storage`.
- The footer and contact page use the Google location link and Instagram profile configured in `src/components/site/BoutiqueLinks.tsx`.
- Test a real browser sign-in, a product upload, buyer checkout, and owner order review on the deployed host before launch. Password hashing uses PBKDF2-SHA256 with 600,000 iterations. Check Worker CPU usage during sign-in and choose a plan with adequate limits. Customer accounts use email as an identifier and have no email verification or self-service password reset.
- Use a custom domain for production and leave the bucket private. Static assets use the Workers assets binding and public/_headers. Uploaded photos get content-based URLs, ETags, and a one-year immutable lifetime. The X-LJ-Cache response header identifies Worker cache hits. Never cache account, checkout, admin or server-function responses with a broad cache rule. Configure abuse controls for login and guest checkout on the production domain.

## Verification

```sh
npm run check
npm test
npm run build
npx wrangler deploy --dry-run
```

[Cloudflare TanStack Start guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/) · [Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)
