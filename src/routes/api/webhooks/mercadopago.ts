import { createFileRoute } from "@tanstack/react-router";

import { handleWebhook } from "@/lib/pagamentos.server";

export const Route = createFileRoute("/api/webhooks/mercadopago")({
  server: { handlers: { POST: ({ request }) => handleWebhook(request) } },
});
