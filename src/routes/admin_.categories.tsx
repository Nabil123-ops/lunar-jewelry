import { createFileRoute } from "@tanstack/react-router";
import { Admin } from "./admin";
export const Route = createFileRoute("/admin_/categories")({
  head: () => ({
    meta: [{ title: "Lunaria Studio · Categories" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <Admin tab="categories" />,
});
