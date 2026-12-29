import { createFileRoute, Link } from "@tanstack/react-router";
import { Bag } from "@/components/site/Bag";
import { useI18n } from "@/lib/i18n";
import { useCart } from "@/lib/cart";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "Your Bag — Lunaria Jewelry" },
      { name: "description", content: "Review the jewellery in your shopping bag." },
      { property: "og:title", content: "Your Bag — Lunaria Jewelry" },
      { property: "og:description", content: "Review the jewellery in your shopping bag." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { t } = useI18n();
  const { count } = useCart();
  return (
    <div className="order-wrap">
      <h1 className="order-title">
        {t("bag")} <sup>{count}</sup>
      </h1>
      <Bag />
    </div>
  );
}
