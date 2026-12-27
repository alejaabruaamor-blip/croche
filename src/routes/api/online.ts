import { createFileRoute } from "@tanstack/react-router";

import { ping, readOnline } from "@/lib/online.server";

export const Route = createFileRoute("/api/online")({
  server: {
    handlers: {
      GET: ({ request }) => readOnline(request),
      POST: ({ request }) => ping(request),
    },
  },
});
