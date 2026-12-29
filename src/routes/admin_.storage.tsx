import { createFileRoute } from "@tanstack/react-router";
import { Admin } from "./admin";
export const Route = createFileRoute("/admin_/storage")({
  head: () => ({
    meta: [{ title: "Lunaria Studio · Storage" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <Admin tab="storage" />,
});
