import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
export const studioState = createServerFn({ method: "POST" }).handler(async () =>
  (await import("./shop-account.server")).state(),
);
export const currentAccount = createServerFn({ method: "POST" }).handler(async () =>
  (await import("./shop-account.server")).current(),
);
export const logout = createServerFn({ method: "POST" }).handler(async () =>
  (await import("./shop-account.server")).logout(),
);
const email = z.string().trim().toLowerCase().max(254).email();
const key = z.string().regex(/^[a-f0-9]{64}$/);
const salt = z.string().regex(/^[a-f0-9]{32}$/);

export const getLoginSalt = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ email, admin: z.boolean() }).parse(input))
  .handler(async ({ data }) =>
    (await import("./shop-account.server")).loginSalt(data.email, data.admin),
  );

export const signInWithKey = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        email,
        key,
        salt,
        token: z.string().max(512).optional(),
        action: z.enum(["login", "studio", "setup", "register"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => (await import("./shop-account.server")).authenticate(data));

export const updateStudioKey = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ oldKey: key, newKey: key, salt }).parse(input))
  .handler(async ({ data }) => (await import("./shop-account.server")).changePassword(data));
