import { createFileRoute } from "@tanstack/react-router";

import { readAdmin } from "@/lib/admin.server";

export const Route = createFileRoute("/api/admin")({
  server: {
    handlers: {
      GET: ({ request }) => readAdmin(request),
    },
  },
});
