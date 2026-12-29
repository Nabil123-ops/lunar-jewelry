import { createFileRoute } from "@tanstack/react-router";
import { Admin } from "./admin";
export const Route = createFileRoute("/admin_/products")({
  head: () => ({
    meta: [{ title: "Lunaria Studio · Products" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <Admin tab="products" />,
});
