import { createFileRoute } from "@tanstack/react-router";

import { createPayment, readPayment } from "@/lib/pagamentos.server";

export const Route = createFileRoute("/api/pagamentos")({
  server: {
    handlers: {
      GET: ({ request }) => readPayment(request),
      POST: ({ request }) => createPayment(request),
    },
  },
});
