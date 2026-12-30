import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ShoppingBag, ArrowLeft, Gift, Heart, Truck } from "lucide-react";
import { productsQuery } from "@/lib/catalog";
import { useCart } from "@/lib/cart";
import { useWishlist } from "@/lib/wishlist";
import { useI18n } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";

import { WhatsAppIcon } from "@/components/site/Brand";
import { ProductCard } from "@/components/site/ProductCard";
import { ProductGallery } from "@/components/site/ProductGallery";

export const Route = createFileRoute("/product/$slug")({
  loader: async ({ context, params }) => {
    const all = await context.queryClient.ensureQueryData(productsQuery);
    const p = all.find((x) => x.slug === params.slug && x.active);
    if (!p) throw notFound();
    return {
      ...p,
      related: all
        .filter((other) => other.active && other.slug !== p.slug)
        .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category))
        .slice(0, 4),
    };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.name} — Lunaria Jewelry` },
          { name: "description", content: loaderData.description },
          { property: "og:title", content: loaderData.name },
          { property: "og:description", content: loaderData.description },
          { property: "og:type", content: "product" },
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : [{ title: "Unavailable — Lunaria Jewelry" }, { name: "robots", content: "noindex" }],
  }),
  component: ProductPage,
});

function ProductPage() {
  const p = Route.useLoaderData();
  const { add } = useCart();
  const { slugs, toggle } = useWishlist();
  const { t } = useI18n();
  const saved = slugs.includes(p.slug);
  const { data = p.related } = useQuery(productsQuery);
  const related = data
    .filter((other) => other.active && other.slug !== p.slug)
    .sort((a, b) => Number(b.category === p.category) - Number(a.category === p.category))
    .slice(0, 4);
  return (
    <div className="wrap product-view pt-6 pb-16">
      <Link
        to="/shop"
        className="inline-flex items-center gap-2 eyebrow text-muted-foreground mb-6"
      >
        <ArrowLeft size={17} className="rtl:rotate-180" /> {t("allJewellery")}
      </Link>
      <div className="grid md:grid-cols-2 gap-8 md:gap-[6vw] items-center">
        <ProductGallery key={p.slug} piece={p} />
        <div className="product-copy md:max-w-lg animate-rise">
          <p className="eyebrow text-beige-dark">{p.material}</p>
          <h1 className="text-[clamp(2.6rem,4.5vw,4.5rem)] leading-[1.04] mt-4">{p.name}</h1>
          <p className="text-xl mt-5">
            <bdi dir="ltr">$0</bdi> · {t("inquire")}
          </p>
          <p className="mt-6 pt-6 border-t text-muted-foreground leading-7">{p.description}</p>
          <div className="flex gap-3 mt-8">
            <button onClick={() => add(p.slug)} className="action flex-1">
              <ShoppingBag />
              {t("addToBag")}
            </button>
            <button
              onClick={() => toggle(p.slug)}
              aria-label={saved ? t("saved") : t("saveWishlist")}
              aria-pressed={saved}
              className="border border-foreground grid place-items-center w-14"
            >
              <Heart size={20} className={saved ? "fill-foreground" : ""} />
            </button>
          </div>
          <Link
            to="/checkout"
            search={{ piece: p.slug }}
            className="flex gap-3 justify-center items-center mt-3 py-4 bg-ivory hover:bg-beige text-sm transition-colors"
          >
            <WhatsAppIcon />
            {t("checkout")}
          </Link>
          <ul className="mt-7 space-y-4 text-sm text-muted-foreground">
            <li className="flex gap-3 items-center">
              <Truck size={19} />
              {t("payment")}
            </li>
            <li className="flex gap-3 items-center">
              <Gift size={19} />
              {t("giftText")}
            </li>
          </ul>
        </div>
      </div>
      {related.length > 0 && (
        <section className="mt-16 md:mt-24">
          <h2 className="section-title">{t("more")}</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-9">
            {related.map((item) => (
              <ProductCard key={item.slug} p={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
