import { clientKey, newSalt } from "./password";
import { getLoginSalt, signInWithKey, updateStudioKey } from "./studio.functions";

type Input = {
  email: string;
  password: string;
  action: "studio" | "setup" | "login" | "register";
  token?: string;
};
const limited = { ok: false, message: "Wait five minutes before trying again." };
export function signInError() {
  if (!window.isSecureContext) return "Open this page over HTTPS to sign in.";
  if (!window.crypto?.subtle)
    return "This browser cannot verify passwords. Use an updated browser.";
  if (!navigator.onLine) return "You appear to be offline. Reconnect and try again.";
  return "The account service did not complete your request. Reload this page and try again.";
}
export async function authenticate({ data }: { data: Input }) {
  const { action, email, password, token } = data;
  const min = action === "studio" ? 8 : 12;
  if (password.length < min || password.length > 128)
    return { ok: false, message: "Use " + min + " to 128 characters." };
  const salt =
    action === "setup" || action === "register"
      ? newSalt()
      : await getLoginSalt({ data: { email, admin: action === "studio" } });
  if (!salt) return limited;
  const key = await clientKey(password, salt);
  return signInWithKey({ data: { email, action, token, key, salt } });
}
export async function changeStudioPassword(
  email: string,
  oldPassword: string,
  newPassword: string,
) {
  if (oldPassword === newPassword || newPassword.length < 12 || newPassword.length > 128)
    return { ok: false, message: "Choose a different password of 12 to 128 characters." };
  const current = await getLoginSalt({ data: { email, admin: true } });
  if (!current) return limited;
  const salt = newSalt();
  const oldKey = await clientKey(oldPassword, current);
  const newKey = await clientKey(newPassword, salt);
  return updateStudioKey({ data: { oldKey, newKey, salt } });
}
