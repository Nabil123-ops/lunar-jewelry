import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    cloudflare({
      viteEnvironment: { name: "ssr" },
      config: () => {
        const bucket = process.env["LUNARIA_R2_BUCKET"]?.trim();
        return bucket ? { r2_buckets: [{ binding: "IMAGES", bucket_name: bucket }] } : {};
      },
    }),
    tailwind(),
    tanstackStart({ server: { entry: "server" } }),
    react(),
  ],
  css: {
    lightningcss: {
      targets: { safari: 15 << 16, ios_saf: 15 << 16, chrome: 90 << 16, firefox: 90 << 16 },
    },
  },
  build: { cssTarget: ["safari15", "ios15", "chrome90", "firefox90"] },
});
