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
export const authenticate = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        email: z.string().trim().toLowerCase().max(254).email(),
        password: z.string().min(8).max(128),
        token: z.string().max(512).optional(),
        action: z.enum(["login", "studio", "setup", "register"]),
      })
      .refine((value) => value.action === "studio" || value.password.length >= 12, {
        message: "Use at least 12 characters.",
        path: ["password"],
      })
      .parse(input),
  )
  .handler(async ({ data }) => (await import("./shop-account.server")).authenticate(data));

export const changeStudioPassword = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        oldPassword: z.string().min(8).max(128),
        newPassword: z.string().min(12).max(128),
      })
      .parse(input),
  )
  .handler(async ({ data }) => (await import("./shop-account.server")).changePassword(data));
