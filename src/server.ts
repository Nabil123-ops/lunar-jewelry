import handler from "@tanstack/react-start/server-entry";
import { serveImage } from "./lib/media.server";
import { initializeEmptyStore } from "./lib/initialize.server";
import { store } from "./lib/storage.server";

export default {
  async fetch(request: Request) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/media/shop/")) return serveImage(request);
    await initializeEmptyStore(store());
    const result = await handler.fetch(request);
    const headers = new Headers(result.headers);
    headers.set("Cache-Control", "private, no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    headers.set(
      "Content-Security-Policy",
      "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    );
    return new Response(result.body, {
      status: result.status,
      statusText: result.statusText,
      headers,
    });
  },
};
