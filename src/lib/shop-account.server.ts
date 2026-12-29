import { getCookie, setCookie, deleteCookie, getRequest } from "@tanstack/react-start/server";
import { createHash, randomBytes, timingSafeEqual, pbkdf2Sync } from "node:crypto";
import { bindings, store } from "./storage.server";

type Account = { id: string; email: string; role: "admin" | "customer" };
type Credentials = {
  email: string;
  password: string;
  action: "login" | "register" | "setup" | "studio";
  token?: string | undefined;
};
const cookie = "__Host-lunaria";
const flags = { httpOnly: true, sameSite: "lax", secure: true, path: "/" } as const;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const match = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
const hash = (password: string, salt: string) =>
  pbkdf2Sync(password, salt, 600000, 32, "sha256").toString("hex");

export async function current() {
  const token = getCookie(cookie);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return store()
    .prepare(
      "SELECT a.id,a.email,a.role FROM sessions s JOIN accounts a ON a.id=s.user_id WHERE s.token_hash=? AND s.expires>unixepoch()",
    )
    .bind(digest(token))
    .first<Account>();
}
export async function shopAccount() {
  const account = await current();
  if (!account) throw new Error("Sign in again to continue.");
  return { userId: account.id };
}
export async function state() {
  const owner = await store().prepare("SELECT 1 FROM accounts WHERE role='admin'").first();
  return { setup: !owner, configured: (bindings().ADMIN_SETUP_TOKEN?.length ?? 0) >= 32 };
}
export async function logout() {
  const previous = getCookie(cookie);
  if (previous)
    await store().prepare("DELETE FROM sessions WHERE token_hash=?").bind(digest(previous)).run();
  deleteCookie(cookie, flags);
}
async function limited(request: Request, admin: boolean) {
  const tick = Math.floor(Date.now() / 300000);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const row = await store()
    .prepare(
      "INSERT INTO attempts(bucket,window_id,attempts) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN window_id=excluded.window_id THEN attempts+1 ELSE 1 END,window_id=excluded.window_id RETURNING attempts",
    )
    .bind(digest(ip + (admin ? ":studio" : ":shop")), tick)
    .first<{ attempts: number }>();
  return !row || row.attempts > 10;
}
export async function authenticate({ email, password, action, token }: Credentials) {
  const request = getRequest();
  const url = new URL(request.url);
  const denied = { ok: false, message: "Check your email and password, then try again." };
  const admin = action === "studio" || action === "setup";
  if (
    request.headers.get("origin") !== url.origin ||
    (url.protocol !== "https:" && !["127.0.0.1", "localhost"].includes(url.hostname))
  )
    return denied;
  if (await limited(request, admin))
    return { ok: false, message: "Too many attempts. Wait five minutes and retry." };
  const db = store();
  const role = admin ? "admin" : "customer";
  let id: string;
  if (action === "register" || action === "setup") {
    if (admin) {
      const secret = bindings().ADMIN_SETUP_TOKEN;
      if (
        !secret ||
        secret.length < 32 ||
        !token ||
        !match(secret, token) ||
        !(await state()).setup
      )
        return { ok: false, message: "Setup is locked or the setup token is incorrect." };
    }
    const salt = randomBytes(16).toString("hex");
    id = crypto.randomUUID();
    const created = await db
      .prepare(
        "INSERT INTO accounts(id,email,role,salt,password_hash) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
      )
      .bind(id, email, role, salt, hash(password, salt))
      .run();
    if (!created.meta.changes)
      return { ok: false, message: "Account already exists. Please sign in." };
  } else {
    const account = await db
      .prepare("SELECT id,salt,password_hash FROM accounts WHERE email=? AND role=?")
      .bind(email, role)
      .first<{ id: string; salt: string; password_hash: string }>();
    const test = hash(password, account?.salt ?? randomBytes(16).toString("hex"));
    if (!account || !match(test, account.password_hash)) return denied;
    id = account.id;
  }
  const session = randomBytes(32).toString("hex");
  const ttl = admin ? 28800 : 604800;
  await db.batch([
    db
      .prepare("DELETE FROM sessions WHERE expires<=unixepoch() OR token_hash=?")
      .bind(digest(getCookie(cookie) ?? "")),
    db.prepare("DELETE FROM attempts WHERE window_id<?").bind(Math.floor(Date.now() / 300000)),
    db
      .prepare("INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,unixepoch()+?)")
      .bind(digest(session), id, ttl),
  ]);
  setCookie(cookie, session, { ...flags, maxAge: ttl });
  return { ok: true, message: "" };
}

export async function changePassword({
  oldPassword,
  newPassword,
}: {
  oldPassword: string;
  newPassword: string;
}) {
  const request = getRequest();
  const account = await current();
  if (request.headers.get("origin") !== new URL(request.url).origin || account?.role !== "admin")
    throw new Error("Owner access required.");
  if (await limited(request, true))
    return { ok: false, message: "Wait five minutes before trying again." };
  if (newPassword === oldPassword || newPassword.length < 12)
    return { ok: false, message: "Choose a different password of at least 12 characters." };
  const db = store();
  const saved = await db
    .prepare("SELECT salt,password_hash FROM accounts WHERE id=? AND role='admin'")
    .bind(account.id)
    .first<{ salt: string; password_hash: string }>();
  if (!saved || !match(hash(oldPassword, saved.salt), saved.password_hash))
    return { ok: false, message: "Check your current password." };
  const salt = randomBytes(16).toString("hex");
  const [result] = await db.batch([
    db
      .prepare(
        "UPDATE accounts SET salt=?,password_hash=? WHERE id=? AND role='admin' AND password_hash=?",
      )
      .bind(salt, hash(newPassword, salt), account.id, saved.password_hash),
    db
      .prepare(
        "DELETE FROM sessions WHERE user_id=? AND EXISTS (SELECT 1 FROM accounts WHERE id=? AND salt=?)",
      )
      .bind(account.id, account.id, salt),
  ]);
  if (!(result as { meta: { changes: number } }).meta.changes)
    return { ok: false, message: "The account changed. Sign in again." };
  deleteCookie(cookie, flags);
  return { ok: true, message: "Password updated." };
}
