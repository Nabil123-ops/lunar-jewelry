import { createFileRoute } from "@tanstack/react-router";
import { Admin } from "./admin";
export const Route = createFileRoute("/admin_/settings")({
  head: () => ({
    meta: [{ title: "Lunaria Studio · Settings" }, { name: "robots", content: "noindex" }],
  }),
  component: () => <Admin tab="settings" />,
});
