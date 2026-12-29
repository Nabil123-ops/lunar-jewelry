import { createFileRoute } from "@tanstack/react-router";
import { Admin } from "./admin";
export const Route = createFileRoute("/admin_/orders")({
  head: () => ({
    meta: [{ title: "Lunaria Studio · Orders" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <Admin tab="orders" />,
});
