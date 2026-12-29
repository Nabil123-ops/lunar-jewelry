import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { WhatsAppIcon } from "@/components/site/Brand";
import { PieceImage } from "@/components/site/PieceImage";
import { useCart } from "@/lib/cart";
import { productsQuery } from "@/lib/catalog";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { inquiryLink, orderSchema } from "@/lib/checkout";
import { placeOrder, placeOrderSignedIn } from "@/lib/orders.functions";

export const Route = createFileRoute("/checkout")({
  validateSearch: z.object({ piece: z.string().min(1).max(100).optional() }),
  head: () => ({
    meta: [{ title: "WhatsApp inquiry — Lunaria Jewelry" }, { name: "robots", content: "noindex" }],
  }),
  component: Checkout,
});

function Checkout() {
  const { piece } = Route.useSearch();
  const { t, lang } = useI18n();
  const { lines: bag, clear } = useCart();
  const { user, ready } = useAuth();
  const { data: products = [], isPending, isError } = useQuery(productsQuery);
  const cache = useQueryClient();
  const guest = useServerFn(placeOrder);
  const customer = useServerFn(placeOrderSignedIn);
  const [receipt, setReceipt] = useState<{ id: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);
  const submitting = useRef(false);
  const lines = piece ? [{ slug: piece, qty: 1 }] : bag;
  const rows = lines.flatMap((line) => {
    const item = products.find((p) => p.slug === line.slug && p.active);
    return item ? [{ item, qty: line.qty }] : [];
  });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || submitting.current) return;
    const form = new FormData(e.currentTarget);
    key.current ??= crypto.randomUUID();
    const parsed = orderSchema.safeParse({
      requestId: key.current,
      name: form.get("name"),
      phone: form.get("phone"),
      notes: form.get("notes"),
      lines,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(
        t(field === "name" ? "invalidName" : field === "phone" ? "invalidPhone" : "verifyItems"),
      );
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await (user ? customer : guest)({ data: parsed.data });
      const url = inquiryLink(lang, saved.id, saved.items, parsed.data);
      setReceipt({ id: saved.id, url });
      if (!piece) clear();
      void cache.invalidateQueries({ queryKey: ["admin-orders"] });
      void cache.invalidateQueries({ queryKey: ["my-orders"] });
      window.scrollTo(0, 0);
      window.location.assign(url);
    } catch {
      submitting.current = false;
      setError(t("failedOrder"));
    } finally {
      setBusy(false);
    }
  }

  if (receipt)
    return (
      <section
        className="receipt mx-auto max-w-xl px-6 py-20 text-center animate-rise"
        role="status"
      >
        <div className="receipt-seal">
          <WhatsAppIcon size={24} />
        </div>
        <h1 className="text-5xl my-5">{t("received")}</h1>
        <bdi className="text-sm break-all">{receipt.id}</bdi>
        <p className="mt-5 text-muted-foreground leading-7">{t("draftHint")}</p>
        <a className="action mt-7" href={receipt.url} rel="noreferrer">
          <WhatsAppIcon />
          {t("chat")}
        </a>
        <div className="mt-7">
          <Link className="text-link" to="/shop">
            {t("continueShopping")}
          </Link>
        </div>
      </section>
    );
  if (isPending) return <p className="text-center py-24">{t("loading")}</p>;
  if (!lines.length || isError || rows.length !== lines.length)
    return (
      <section className="text-center py-24">
        <h1 className="text-3xl">{t(!lines.length ? "emptyBag" : "verifyItems")}</h1>
        <Link className="text-link mt-6" to={piece || !lines.length ? "/shop" : "/cart"}>
          {t(piece || !lines.length ? "allJewellery" : "editBag")}
        </Link>
      </section>
    );

  return (
    <div className="order-wrap">
      <p className="eyebrow text-beige-dark mb-4" dir="ltr">
        Lunaria Jewelry
      </p>
      <h1 className="order-title inquiry-title">{t("checkout")}</h1>
      <div className="order-layout">
        <form className="checkout-flow grid gap-5" onSubmit={submit}>
          <h2 className="text-3xl">{t("contactDetails")}</h2>
          <label className="grid gap-2 text-sm">
            {t("fullName")}
            <input
              name="name"
              autoComplete="name"
              className="order-field"
              required
              minLength={2}
              maxLength={100}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("telephone")}
            <input
              type="tel"
              dir="ltr"
              name="phone"
              autoComplete="tel"
              className="order-field"
              required
              placeholder="+961 00 000 000"
              maxLength={30}
            />
          </label>
          <label className="grid gap-2 text-sm">
            {t("notes")}
            <textarea
              name="notes"
              maxLength={500}
              rows={3}
              className="order-field"
              placeholder={t("notesHint")}
            />
          </label>
          <p className="order-note">{t("contactHint")}</p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            disabled={busy || !ready}
            type="submit"
            className="action w-full disabled:opacity-60"
          >
            <WhatsAppIcon />
            {busy ? t("busy") : t("checkout")}
          </button>
        </form>
        <aside className="order-panel checkout-summary">
          <div className="order-cover">
            <h2>{t("summary")}</h2>
            {piece ? (
              <Link to="/product/$slug" params={{ slug: piece }}>
                {t("details")}
              </Link>
            ) : (
              <Link to="/cart">{t("editBag")}</Link>
            )}
          </div>
          <div className="order-inner">
            <div className="order-items">
              {rows.map(({ item, qty }) => (
                <div className="order-item" key={item.slug}>
                  <PieceImage piece={item} thumbnail className="aspect-square" />
                  <div>
                    <h3>{item.name}</h3>
                    <p className="text-xs text-muted-foreground mt-2">{item.material}</p>
                  </div>
                  <span dir="ltr">× {qty}</span>
                </div>
              ))}
            </div>
            <div className="subtotal">
              <h3>{t("itemTotal")}</h3>
              <bdi dir="ltr">$0</bdi>
            </div>
            <p className="order-note">{t("payment")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
