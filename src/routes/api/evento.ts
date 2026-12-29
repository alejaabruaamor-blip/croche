import { createFileRoute } from "@tanstack/react-router";

import { countStep, readFunnel } from "@/lib/funil.server";

export const Route = createFileRoute("/api/evento")({
  server: {
    handlers: {
      GET: ({ request }) => readFunnel(request),
      POST: ({ request }) => countStep(request),
    },
  },
});
