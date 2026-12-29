// API de Conversões da Meta: a venda confirmada também sai do servidor.
// O `event_id` é o número do pedido, o mesmo do Pixel no navegador, então a Meta conta uma vez só.
import { createHash } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v23.0";
const SITE = "https://croche-ten.vercel.app";
/** A Meta só junta eventos repetidos por 48 horas: venda mais antiga não é reenviada. */
const MAX_AGE_MS = 47 * 60 * 60 * 1000;

export type PaidOrder = {
  id: string;
  cents: number;
  paidAt?: string | null | undefined;
  email?: string | undefined;
  phone?: string | undefined;
};

const sent = new Set<string>();
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

function cookie(request: Request, name: string) {
  return new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get("cookie") ?? "")?.[1];
}

/** `visitor` é o pedido vindo do navegador de quem comprou; o webhook não tem isso. */
export async function sendPurchase(order: PaidOrder, visitor?: Request) {
  const pixelId = process.env["META_PIXEL_ID"];
  const token = process.env["META_CAPI_TOKEN"];
  if (!pixelId || !token || sent.has(order.id)) return;
  const paid = order.paidAt ? Date.parse(order.paidAt) : Date.now();
  if (!Number.isFinite(paid) || Date.now() - paid > MAX_AGE_MS) return;

  const phone = order.phone?.replace(/\D/g, "");
  const userAgent = visitor?.headers.get("user-agent");
  const ip = visitor?.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const fbp = visitor && cookie(visitor, "_fbp");
  const fbc = visitor && cookie(visitor, "_fbc");
  const event = {
    event_name: "Purchase",
    event_id: order.id,
    event_time: Math.floor(Math.min(paid, Date.now()) / 1000),
    // Evento "website" exige o navegador do comprador.
    action_source: userAgent ? "website" : "system_generated",
    event_source_url: `${SITE}/checkout`,
    user_data: {
      // E-mail e telefone seguem apenas como código embaralhado (SHA-256).
      ...(order.email ? { em: [hash(order.email.trim().toLowerCase())] } : {}),
      ...(phone ? { ph: [hash(phone.length <= 11 ? `55${phone}` : phone)] } : {}),
      external_id: [hash(order.id)],
      ...(userAgent ? { client_user_agent: userAgent } : {}),
      ...(ip ? { client_ip_address: ip } : {}),
      ...(fbp ? { fbp } : {}),
      ...(fbc ? { fbc } : {}),
    },
    custom_data: { value: order.cents / 100, currency: "BRL" },
  };

  sent.add(order.id);
  try {
    const response = await fetch(`${GRAPH}/${pixelId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: [event] }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) {
      sent.delete(order.id);
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      console.error(`Meta recusou a venda ${response.status} ${detail}`);
    }
  } catch (error) {
    sent.delete(order.id);
    console.error("Meta fora do ar", error);
  }
}
