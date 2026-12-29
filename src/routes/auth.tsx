import { useI18n } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { authenticate } from "@/lib/studio.functions";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign In — Lunaria Jewelry" },
      {
        name: "description",
        content:
          "Sign in or create your Lunaria account to save favourites and follow your orders.",
      },
      { property: "og:title", content: "Sign In — Lunaria Jewelry" },
      {
        property: "og:description",
        content:
          "Sign in or create your Lunaria account to save favourites and follow your orders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const field =
  "w-full border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:border-foreground";

function AuthPage() {
  const { t } = useI18n();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email"));
    const password = String(f.get("password"));
    try {
      const result = await authenticate({
        data: { email, password, action: mode === "in" ? "login" : "register" },
      });
      if (result.ok) window.location.assign("/account");
      else setMsg(result.message);
    } catch {
      setMsg("Could not access the account. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="feature member-feature">
      <img src="/editorial/gold.webp" alt="" className="object-[78%_center]" />
      <div>
        <p className="eyebrow text-beige-dark">{t("account")}</p>
        <h1 className="mt-4">{mode === "in" ? t("welcome") : t("create")}</h1>
        <form onSubmit={submit} className="grid gap-5 mt-8 text-sm">
          <label>
            {t("email")}
            <input
              name="email"
              type="email"
              required
              autoComplete="email"
              className={field + " mt-2"}
            />
          </label>
          <label>
            {t("password")} {mode === "up" && <small>(12–128)</small>}
            <input
              name="password"
              type="password"
              required
              minLength={12}
              maxLength={128}
              title="12 to 128 characters"
              autoComplete={mode === "in" ? "current-password" : "new-password"}
              className={field + " mt-2"}
            />
          </label>
          {msg && (
            <p role="status" className="text-muted-foreground">
              {msg}
            </p>
          )}
          <button disabled={busy} className="action disabled:opacity-50">
            {busy ? t("loading") : mode === "in" ? t("signIn") : t("create")}
          </button>
        </form>
        <button
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setMsg("");
          }}
          className="mt-6 text-link"
        >
          {mode === "in" ? t("create") : t("signIn")}
        </button>
      </div>
    </section>
  );
}
