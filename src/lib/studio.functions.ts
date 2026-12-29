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
        password: z.string().min(12).max(128),
        token: z.string().max(512).optional(),
        action: z.enum(["login", "studio", "setup", "register"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => (await import("./shop-account.server")).authenticate(data));
