import { createFileRoute } from "@tanstack/react-router";

import { findAccess } from "@/lib/meu-acesso.server";

export const Route = createFileRoute("/api/meu-acesso")({
  server: {
    handlers: { POST: ({ request }) => findAccess(request) },
  },
});
