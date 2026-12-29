import { StudioLogin } from "@/components/site/StudioLogin";
import { changeStudioPassword } from "@/lib/sign-in";
import { studioState, logout as endSession } from "@/lib/studio.functions";
import type { ShopChange } from "@/lib/store.functions";
import { photoChoices } from "@/lib/product-images";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  adminProducts,
  adminOrders,
  editShop,
  uploadImage,
  storageStatus,
  statuses,
} from "@/lib/store.functions";
import { PieceImage } from "@/components/site/PieceImage";
import { paymentLabel, replyLink } from "@/lib/checkout";
import { useAuth } from "@/lib/auth";
import {
  useCategories,
  infoQuery,
  formatPrice,
  images,
  type Product,
  type ShopCategory,
} from "@/lib/catalog";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — Lunaria Jewelry" },
      { name: "description", content: "Manage products, orders and announcements." },
      { property: "og:title", content: "Admin Dashboard — Lunaria" },
      { property: "og:description", content: "Manage the Lunaria boutique." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <Admin tab="orders" />,
});

const field =
  "w-full border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:border-foreground";
const tabs = ["orders", "products", "categories", "settings", "storage"] as const;
const StudioContext = createContext({ id: "" });
function useStorage() {
  const { id } = useContext(StudioContext);
  return useQuery({
    queryKey: ["storage", id],
    queryFn: () => storageStatus(),
    enabled: !!id,
  });
}
async function change(data: ShopChange) {
  try {
    await editShop({ data });
    return true;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Could not save changes.");
    return false;
  }
}

export function Admin({ tab }: { tab: (typeof tabs)[number] }) {
  const { user, isAdmin, ready } = useAuth();

  const qc = useQueryClient();
  const session = useQuery({
    queryKey: ["studio-session"],
    queryFn: () => studioState(),
    retry: 1,
    refetchInterval: 60000,
  });
  async function logout() {
    try {
      await endSession();
      if (user) forgetDraft(user.id);
      qc.clear();
      window.location.replace("/admin");
    } catch {
      toast.error("Could not sign out. Please retry.");
    }
  }
  if (!ready || session.isPending)
    return <div className="py-24 text-center text-muted-foreground">Loading…</div>;
  if (!user || !isAdmin)
    return session.data ? (
      <StudioLogin setup={session.data.setup} configured={session.data.configured} />
    ) : (
      <button className="action m-12" onClick={() => session.refetch()}>
        Retry studio connection
      </button>
    );
  return (
    <StudioContext.Provider value={{ id: user.id }}>
      <div className="mx-auto max-w-7xl px-6 py-14">
        <button onClick={logout} className="float-right text-link">
          Sign out
        </button>
        <p className="eyebrow text-beige-dark">Lunaria</p>
        <h1 className="text-5xl mt-2">Admin Dashboard</h1>
        <div className="flex flex-wrap gap-x-7 gap-y-4 mt-8 mb-10 eyebrow border-b border-border">
          {tabs.map((t) => (
            <Link
              key={t}
              to={`/admin/${t}` as const}
              aria-current={tab === t ? "page" : undefined}
              className={`pb-3 -mb-px border-b ${tab === t ? "border-foreground" : "border-transparent text-muted-foreground"}`}
            >
              {t}
            </Link>
          ))}
        </div>
        {tab === "orders" && <Orders />}
        {tab === "products" && <Products />}
        {tab === "settings" && (
          <>
            <Settings />
            <PasswordForm />
          </>
        )}
        {tab === "categories" && <Categories />}
        {tab === "storage" && <Storage />}
      </div>
    </StudioContext.Provider>
  );
}

function Orders() {
  const qc = useQueryClient();
  const { id } = useContext(StudioContext);
  const orders = useInfiniteQuery({
    queryKey: ["admin-orders", id],
    refetchInterval: 30000,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      return adminOrders({ data: pageParam });
    },
    getNextPageParam: (page, _, offset) => (page.length === 50 ? offset + 50 : undefined),
  });
  const data = orders.data?.pages.flat() ?? [];
  const setStatus = async (id: string, value: string) => {
    const status = statuses.find((s) => s === value);
    if (status && (await change({ action: "status", id, status }))) {
      toast.success("Order updated");
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      qc.invalidateQueries({ queryKey: ["my-orders"] });
    }
  };
  if (orders.isPending) return <p>Loading orders…</p>;
  if (orders.isError)
    return (
      <button className="text-link" onClick={() => orders.refetch()}>
        Could not load orders. Retry
      </button>
    );
  if (!data.length) return <p className="text-muted-foreground">No inquiries or orders yet.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-3xl">Inquiries &amp; orders</h2>
        <button className="text-link" disabled={orders.isFetching} onClick={() => orders.refetch()}>
          Refresh
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        An inquiry is saved before WhatsApp opens. Confirm the price and availability with the
        customer before marking it confirmed.
      </p>
      {data.map((o) => {
        const items = o.items;
        const reply = o.payment === "whatsapp" ? replyLink(o.phone, o.id) : null;
        return (
          <div key={o.id} className="border border-border p-5 grid md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="font-display text-xl break-all">{o.id}</p>
              <p className="text-muted-foreground">{new Date(o.created_at).toLocaleString()}</p>
              <p className="eyebrow mt-2">{paymentLabel(o.payment)}</p>
            </div>
            <div>
              <p className="font-medium break-words">{o.name}</p>
              <a
                className="underline break-all"
                dir="ltr"
                href={o.phone.includes("@") ? `mailto:${o.phone}` : `tel:${o.phone}`}
              >
                {o.phone}
              </a>
              {reply && (
                <a
                  className="block text-link mt-3"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={reply}
                >
                  Reply on WhatsApp
                </a>
              )}
              {(o.city || o.address) && (
                <p className="text-muted-foreground">
                  {[o.city, o.address].filter(Boolean).join(" · ")}
                </p>
              )}
              {o.notes && (
                <p className="italic mt-1 break-words whitespace-pre-wrap">“{o.notes}”</p>
              )}
            </div>
            <div>
              {items.map((i, n) => (
                <p className="break-words" key={n}>
                  {i.qty} × {i.name}
                </p>
              ))}
              {o.payment !== "whatsapp" && (
                <p className="mt-2 font-medium">{formatPrice(Number(o.total))}</p>
              )}
            </div>
            <div>
              <select
                aria-label={"Status " + o.id}
                value={o.status}
                onChange={(e) => setStatus(o.id, e.target.value)}
                className={field}
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
        );
      })}
      {orders.hasNextPage && (
        <button
          className="text-link"
          disabled={orders.isFetchingNextPage}
          onClick={() => orders.fetchNextPage()}
        >
          Load more orders
        </button>
      )}
    </div>
  );
}

const blank: Product = {
  slug: "",
  name: "",
  price: 0,
  category: "women",
  subcategory: "",
  material: "",
  image_url: images.ring,
  description: "",
  is_new: false,
  active: true,
};

function draftKey(id: string) {
  return "lunaria:product-draft:" + id;
}
function forgetDraft(id: string) {
  try {
    sessionStorage.removeItem(draftKey(id));
  } catch {
    /* Storage may be disabled. */
  }
}
function readDraft(id: string): { product: Product; create: boolean } | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey(id)) ?? "null");
    if (
      value &&
      typeof value.create === "boolean" &&
      Object.entries(blank).every(([k, v]) => typeof value.product[k] === typeof v)
    )
      return value;
  } catch {
    /* A missing draft must not block editing. */
  }
  return null;
}

function Products() {
  const qc = useQueryClient();
  const { id } = useContext(StudioContext);
  const categories = useCategories();
  const cloud = useStorage().data?.mode === "d1";
  const [busy, setBusy] = useState(false);
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["admin-products", id],
    queryFn: async () => {
      return adminProducts();
    },
  });
  const [edit, setEdit] = useState<Product | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);
  const cat = categories.find((c) => c.id === edit?.category);
  const [draft, setDraft] = useState(() => readDraft(id));
  const [savedLocally, showSaved] = useState(false);
  useEffect(() => {
    if (!edit) return;
    try {
      sessionStorage.setItem(draftKey(id), JSON.stringify({ product: edit, create: isNewItem }));
      showSaved(true);
    } catch {
      showSaved(false);
    }
  }, [edit, isNewItem, id]);
  function closeEditor() {
    forgetDraft(id);
    setDraft(null);
    setEdit(null);
    showSaved(false);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit || busy) return;
    const row = {
      ...edit,
      price: 0 as const,
      slug:
        edit.slug ||
        edit.name
          .toLowerCase()
          .normalize("NFD")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, ""),
    };
    if (!row.slug) {
      toast.error("Enter a product name containing letters or numbers.");
      return;
    }
    setBusy(true);
    const ok = await change({ action: "save", product: row, create: isNewItem });
    setBusy(false);
    if (!ok) return;
    toast.success("Product saved");
    qc.invalidateQueries({ queryKey: ["admin-products"] });
    closeEditor();
    qc.invalidateQueries({ queryKey: ["products"] });
  }
  async function remove(slug: string) {
    if (!confirm("Delete this product permanently?")) return;
    if (await change({ action: "remove", slug })) {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["admin-products"] });
    }
  }
  if (isPending) return <p>Loading products…</p>;
  if (isError)
    return (
      <button className="text-link" onClick={() => refetch()}>
        Could not load products. Retry
      </button>
    );
  if (edit)
    return (
      <form onSubmit={save} className="max-w-2xl grid gap-4">
        <h2 className="text-3xl">{isNewItem ? "New product" : `Edit ${edit.name}`}</h2>
        <p role="status" className="text-sm text-muted-foreground">
          {busy
            ? "Saving changes…"
            : savedLocally
              ? "Draft saved in this tab · Save to publish"
              : "Unsaved changes"}
        </p>
        <input
          required
          placeholder="Name"
          value={edit.name}
          onChange={(e) => setEdit({ ...edit, name: e.target.value })}
          className={field}
        />
        <div className="grid grid-cols-2 gap-4">
          <p className="text-sm p-3 bg-ivory">$0 · Inquire via WhatsApp</p>
          <input
            placeholder="Material (e.g. 18K Yellow Gold · Diamond)"
            value={edit.material}
            onChange={(e) => setEdit({ ...edit, material: e.target.value })}
            className={field}
          />
          <select
            value={edit.category}
            onChange={(e) => setEdit({ ...edit, category: e.target.value, subcategory: "" })}
            className={field}
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={edit.subcategory}
            onChange={(e) => setEdit({ ...edit, subcategory: e.target.value })}
            className={field}
          >
            <option value="">— Sub-category —</option>
            {cat?.subs.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <textarea
          rows={3}
          placeholder="Description"
          value={edit.description}
          onChange={(e) => setEdit({ ...edit, description: e.target.value })}
          className={field}
        />
        {cloud && (
          <Photo
            value={edit.image_url}
            onChange={(url) =>
              setEdit((current) => (current ? { ...current, image_url: url } : null))
            }
            onBusy={setBusy}
          />
        )}
        <input
          disabled={busy}
          placeholder="Image link"
          value={edit.image_url}
          onChange={(e) => setEdit({ ...edit, image_url: e.target.value })}
          className={field}
        />
        <div className="flex gap-2 flex-wrap">
          {!cloud &&
            photoChoices.map(([u, slug]) => (
              <button
                type="button"
                key={u}
                onClick={() => setEdit({ ...edit, image_url: u })}
                className={`w-16 h-20 border ${edit.image_url === u ? "border-foreground" : "border-transparent"}`}
              >
                <PieceImage
                  thumbnail
                  piece={{ slug, image_url: u, name: slug }}
                  className="w-full h-full"
                />
              </button>
            ))}
        </div>
        <div className="flex gap-6 text-sm">
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={edit.is_new}
              onChange={(e) => setEdit({ ...edit, is_new: e.target.checked })}
            />
            New arrival
          </label>
          <label className="flex gap-2">
            <input
              type="checkbox"
              checked={edit.active}
              onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
            />
            Visible in shop
          </label>
        </div>
        <div className="flex gap-4">
          <button disabled={busy} className="action disabled:opacity-50">
            {busy ? "Please wait…" : "Save"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={closeEditor}
            className="border border-foreground px-8 py-3 eyebrow"
          >
            Cancel
          </button>
        </div>
      </form>
    );
  return (
    <div>
      {draft && (
        <div className="mb-6 p-5 bg-ivory flex gap-5 flex-wrap items-center">
          <span className="flex-1">Unpublished draft · {draft.product.name || "New product"}</span>
          <button
            className="text-link"
            onClick={() => {
              setIsNewItem(draft.create);
              setEdit(draft.product);
            }}
          >
            Resume draft
          </button>
          <button className="text-link" onClick={closeEditor}>
            Discard
          </button>
        </div>
      )}
      <button
        disabled={!!draft}
        onClick={() => {
          setEdit(cloud ? { ...blank, image_url: "" } : blank);
          setIsNewItem(true);
        }}
        className="bg-foreground text-background px-6 py-3 eyebrow mb-8"
      >
        + Add product
      </button>
      <div className="divide-y divide-border border-y border-border">
        {data.map((p) => (
          <div key={p.slug} className="flex items-center gap-4 py-3 text-sm">
            <PieceImage piece={p} thumbnail className="w-14 h-14" />
            <div className="flex-1">
              <p className="font-display text-lg">{p.name}</p>
              <p className="text-muted-foreground">
                {categories.find((c) => c.id === p.category)?.label} · {p.subcategory}{" "}
                {!p.active && "· hidden"}
              </p>
            </div>
            <span>$0 · Inquire</span>
            <button
              disabled={!!draft}
              onClick={() => {
                setEdit(p);
                setIsNewItem(false);
              }}
              className="eyebrow underline"
            >
              Edit
            </button>
            <button onClick={() => remove(p.slug)} className="eyebrow text-destructive">
              Delete
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Settings() {
  const qc = useQueryClient();
  const { data: info, isError } = useQuery(infoQuery);
  const data = info?.announcement;
  const [saving, setSaving] = useState(false);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    const value = String(new FormData(e.currentTarget).get("value") ?? "");
    if (await change({ action: "announcement", value })) {
      toast.success("Announcement updated");
      await qc.invalidateQueries({ queryKey: ["shop-info"] });
    }
    setSaving(false);
  }
  if (isError) return <p>Could not load the announcement.</p>;
  if (data === undefined) return null;
  return (
    <form onSubmit={save} className="max-w-2xl grid gap-4">
      <label className="eyebrow">Top announcement bar</label>
      <input name="value" defaultValue={data} className={field} />
      <button
        disabled={saving}
        className="bg-foreground text-background px-8 py-3 eyebrow justify-self-start"
      >
        {saving ? "Saving…" : "Save"}
      </button>
    </form>
  );
}

function Photo({
  value,
  onChange,
  onBusy,
}: {
  value: string;
  onChange: (url: string) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  async function upload(file: File) {
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Choose an image up to 8 MB.");
      return;
    }
    const form = new FormData();
    form.set("image", file);
    setUploading(true);
    onBusy(true);
    try {
      onChange(await uploadImage({ data: form }));
      toast.success("Photo uploaded. Save to publish your changes.");
    } catch {
      toast.error("Upload failed. Check the image format and storage connection.");
    } finally {
      setUploading(false);
      onBusy(false);
    }
  }
  return (
    <div className="flex items-center gap-4 p-4 bg-ivory">
      {value && <img src={value} alt="Selected photo" className="size-20 object-contain" />}
      <label className="grid gap-2 text-sm min-w-0">
        <strong>{uploading ? "Uploading…" : "Upload photo"}</strong>
        <input
          type="file"
          disabled={uploading}
          className="max-w-full file:underline"
          accept="image/jpeg,image/webp,image/png"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void upload(file);
          }}
        />
        <small>JPEG, PNG or WebP · 8 MB maximum</small>
      </label>
    </div>
  );
}

function Categories() {
  const categories = useCategories();
  const cloud = useStorage().data?.mode === "d1";
  const qc = useQueryClient();
  const [editing, edit] = useState<ShopCategory | null>(null);
  const [busy, setBusy] = useState(false);
  if (!editing)
    return (
      <div className="grid gap-5">
        {cloud ? (
          <button
            className="action justify-self-start"
            onClick={() => edit({ id: "", label: "", blurb: "", subs: [], image: "" })}
          >
            + Add category
          </button>
        ) : (
          <p>Checking storage. See Storage if this persists.</p>
        )}
        {categories.map((c) => (
          <div key={c.id} className="flex gap-4 items-center border-b pb-4">
            {c.image && <img className="size-16 object-cover" alt="" src={c.image} />}
            <div className="flex-1">
              <h2 className="text-2xl">{c.label}</h2>
              <p className="text-sm">{c.subs.length} subcategories</p>
            </div>
            {cloud && (
              <button className="text-link" onClick={() => edit(c)}>
                Edit
              </button>
            )}
          </div>
        ))}
      </div>
    );
  const current = editing;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const label = String(f.get("label")).trim();
    const id =
      current.id ||
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    if (!id || (!current.id && categories.some((c) => c.id === id))) {
      toast.error("Use a unique category name with Latin letters or numbers.");
      return;
    }
    const subs = Array.from(
      new Set(
        String(f.get("subs"))
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    );
    setBusy(true);
    const ok = await change({
      action: "category",
      category: { ...current, id, label, subs, blurb: String(f.get("blurb")) },
    });
    setBusy(false);
    if (ok) {
      await qc.invalidateQueries({ queryKey: ["shop-info"] });
      edit(null);
      toast.success("Category saved");
    }
  }
  return (
    <form className="grid gap-5 max-w-xl" onSubmit={save}>
      <label>
        Category name
        <input name="label" className={field} defaultValue={current.label} required />
      </label>
      <label>
        Description
        <input name="blurb" className={field} defaultValue={current.blurb} />
      </label>
      <label>
        Subcategories, one per line
        <textarea name="subs" className={field} rows={6} defaultValue={current.subs.join("\n")} />
      </label>
      <Photo
        value={current.image}
        onBusy={setBusy}
        onChange={(image) => edit({ ...current, image })}
      />
      <div className="flex gap-6">
        <button className="action" disabled={busy}>
          Save category
        </button>
        <button type="button" disabled={busy} onClick={() => edit(null)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Storage() {
  const { data, isError, refetch } = useStorage();
  return (
    <section className="border border-border p-6">
      <h2 className="text-3xl">Cloudflare</h2>
      <p className="mt-4">
        {data
          ? data.photos === "R2"
            ? "D1 database and R2 image storage connected."
            : "D1 connected. Uploaded photos use database space until you connect an R2 bucket."
          : isError
            ? "Unable to reach storage. Check D1 and any configured R2 bucket."
            : "Checking storage…"}
      </p>
      <button className="text-link mt-5" onClick={() => refetch()}>
        Check again
      </button>
    </section>
  );
}

function PasswordForm() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const oldPassword = String(form.get("oldPassword"));
    const newPassword = String(form.get("newPassword"));
    if (newPassword !== form.get("confirmPassword"))
      return setError("The new passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const result = await changeStudioPassword(user!.email, oldPassword, newPassword);
      if (result.ok) window.location.replace("/admin");
      else setError(result.message);
    } catch {
      setError("Could not update the password. Sign in again and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="max-w-2xl grid gap-4 mt-12 pt-8 border-t border-border">
      <h2 className="text-3xl">Change admin password</h2>
      <p className="text-sm">Use at least 12 characters. Saving signs you out on every device.</p>
      <label>
        Current password
        <input
          className={field}
          type="password"
          name="oldPassword"
          autoComplete="current-password"
          required
          minLength={8}
          maxLength={128}
        />
      </label>
      <label>
        New password
        <input
          className={field}
          type="password"
          name="newPassword"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
      </label>
      <label>
        Confirm new password
        <input
          className={field}
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          required
          minLength={12}
          maxLength={128}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="action justify-self-start" disabled={busy}>
        {busy ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
