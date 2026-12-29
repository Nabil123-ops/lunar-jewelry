import { createServerFn } from "@tanstack/react-start";
import { orderSchema, type OrderInput } from "./checkout";
import { requireShopAuth } from "./shop-auth";

async function saveOrder(data: OrderInput, userId: string | null) {
  const { store, checkoutD1 } = await import("./storage.server");
  return checkoutD1(store(), data, userId);
}

export const placeOrder = createServerFn({ method: "POST" })
  .validator((d: unknown) => orderSchema.parse(d))
  .handler(({ data }) => saveOrder(data, null));

export const placeOrderSignedIn = createServerFn({ method: "POST" })
  .middleware([requireShopAuth])
  .validator((d: unknown) => orderSchema.parse(d))
  .handler(({ data, context }) => saveOrder(data, context.userId));
