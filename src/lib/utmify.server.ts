// Envia cada venda à UTMify: pendente quando a cobrança nasce, aprovada quando a Cakto avisa.
// Formato: https://docs.utmify.com.br/envio-de-vendas
import { PLANS, type PlanId } from "./catalog";

const URL_ORDERS = "https://api.utmify.com.br/api-credentials/orders";
const UTM = [
  "src",
  "sck",
  "utm_source",
  "utm_campaign",
  "utm_medium",
  "utm_content",
  "utm_term",
] as const;

export type Sale = {
  orderId: string;
  status: "waiting_payment" | "paid" | "refused";
  method: "pix" | "card";
  plan: PlanId;
  cents: number;
  feeCents?: number | undefined;
  createdAt?: string | null | undefined;
  paidAt?: string | null | undefined;
  name?: string | undefined;
  email?: string | undefined;
  phone?: string | undefined;
  document?: string | undefined;
  ip?: string | undefined;
  utm?: Partial<Record<(typeof UTM)[number], string | null | undefined>> | undefined;
};

/** A UTMify pede `AAAA-MM-DD HH:MM:SS` em UTC. */
const date = (value: string | null | undefined) => {
  const time = value ? new Date(value) : new Date();
  return (Number.isNaN(time.getTime()) ? new Date() : time)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
};

export function utmifyOrder(sale: Sale) {
  const fee = Math.min(Math.max(sale.feeCents ?? 0, 0), sale.cents - 1);
  return {
    orderId: sale.orderId,
    platform: "Cakto",
    paymentMethod: sale.method === "pix" ? "pix" : "credit_card",
    status: sale.status,
    createdAt: date(sale.createdAt),
    approvedDate: sale.status === "paid" ? date(sale.paidAt) : null,
    refundedAt: null,
    customer: {
      name: sale.name ?? "Cliente",
      email: sale.email ?? "",
      phone: sale.phone?.replace(/\D/g, "") || null,
      document: sale.document?.replace(/\D/g, "") || null,
      country: "BR",
      ...(sale.ip ? { ip: sale.ip } : {}),
    },
    products: [
      {
        id: sale.plan,
        name: PLANS[sale.plan].title,
        planId: null,
        planName: null,
        quantity: 1,
        priceInCents: sale.cents,
      },
    ],
    trackingParameters: Object.fromEntries(UTM.map((key) => [key, sale.utm?.[key] || null])),
    commission: {
      totalPriceInCents: sale.cents,
      gatewayFeeInCents: fee,
      userCommissionInCents: sale.cents - fee,
    },
  };
}

/** Falha na UTMify nunca atrapalha a venda: só fica no registro. */
export async function sendSale(sale: Sale) {
  const token = process.env["UTMIFY_API_TOKEN"]?.trim();
  if (!token) return;
  try {
    const response = await fetch(URL_ORDERS, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-token": token },
      body: JSON.stringify(utmifyOrder(sale)),
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => ""))
        .replace(/[^\s"@]+@[^\s"@]+/g, "[email]")
        .replace(/\d{6,}/g, "[numero]")
        .slice(0, 300);
      console.error(`UTMify recusou a venda ${response.status} ${detail}`);
    }
  } catch (error) {
    console.error("UTMify fora do ar", error);
  }
}
