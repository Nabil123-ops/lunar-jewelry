import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { authenticate } from "@/lib/studio.functions";

export function StudioLogin({ setup, configured }: { setup: boolean; configured: boolean }) {
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      const result = await authenticate({
        data: {
          email: String(data.get("email")),
          password: String(data.get("password")),
          action: setup ? "setup" : "studio",
          token: String(data.get("token") ?? ""),
        },
      });
      if (result.ok) window.location.replace("/admin");
      else setError(result.message);
    } catch {
      setError("Sign-in is unavailable. Check your connection and try again over HTTPS.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="mx-auto my-10 md:my-20 max-w-5xl px-5">
      <div className="grid md:grid-cols-2 border border-foreground/10 bg-ivory">
        <img
          className="w-full h-44 md:h-full md:min-h-[32rem] object-cover"
          src="/editorial/necklaces.webp"
          alt=""
        />
        <form onSubmit={submit} className="grid self-center gap-6 px-6 py-10 md:p-14">
          <div>
            <p className="eyebrow text-beige-dark">Lunaria Jewelry</p>
            <h1 className="mt-3 text-4xl md:text-5xl">
              {setup ? "Create your admin account" : "Private studio"}
            </h1>
            {setup && (
              <p className="text-sm mt-4">
                {configured
                  ? "Use your private setup token once. Choose a password of at least 12 characters."
                  : "Set ADMIN_SETUP_TOKEN to a random Worker secret of at least 32 characters, then reload this page."}
              </p>
            )}
          </div>
          {setup && (
            <label className="grid gap-2 text-sm">
              Setup token
              <input
                name="token"
                type="password"
                autoComplete="off"
                required
                minLength={32}
                maxLength={512}
                className="border-b border-foreground/40 bg-transparent py-3 text-base"
              />
            </label>
          )}
          <label className="grid gap-2 text-sm">
            Email
            <input
              required
              name="email"
              type="email"
              autoComplete="username"
              className="border-b border-foreground/40 bg-transparent py-3 text-base"
            />
          </label>
          <label className="grid gap-2 text-sm">
            Password
            <span className="flex items-center border-b border-foreground/40">
              <input
                required
                name="password"
                type={visible ? "text" : "password"}
                minLength={setup ? 12 : 8}
                maxLength={128}
                autoComplete={setup ? "new-password" : "current-password"}
                className="min-w-0 grow bg-transparent py-3 text-base"
              />
              <button
                type="button"
                aria-label={visible ? "Hide password" : "Show password"}
                onClick={() => setVisible(!visible)}
                className="p-2"
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || (setup && !configured)}
            className="action disabled:opacity-60"
          >
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" size={16} />
                Signing in…
              </>
            ) : setup ? (
              "Create admin"
            ) : (
              "Sign in"
            )}
          </button>
        </form>
      </div>
    </section>
  );
}
