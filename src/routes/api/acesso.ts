import { createFileRoute } from "@tanstack/react-router";

import { serveAccess } from "@/lib/entrega.server";

export const Route = createFileRoute("/api/acesso")({
  server: {
    handlers: {
      GET: ({ request }) => serveAccess(request),
    },
  },
});
