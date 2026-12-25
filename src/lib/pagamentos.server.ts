import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import {
  ORDER_BUMPS,
  PRODUCT,
  isValidEmail,
  isValidPhone,
  totalCents,
  type BumpId,
  type OrderStatus,
  type OrderView,
} from "./catalog";

const MP_API = "https://api.mercadopago.com";
const PIX_MINUTES = 31; // o mínimo aceito pelo Mercado Pago é 30 minutos
const UNPAID_TTL = 60 * 60 * 24 * 30;

const LINK_VARS: Record<"completo" | BumpId, string> = {
  completo: "LINK_ACESSO_COMPLETO",
  fe: "LINK_PACK_FE",
  natal: "LINK_PACK_NATAL",
  bebe: "LINK_PACK_BEBE",
  papelaria: "LINK_PAPELARIA",
};

/** Sem TODAS as variáveis o pagamento fica desligado: nunca cobrar sem poder confirmar e entregar. */
function readConfig() {
  const env = process.env;
  const config = {
    token: env["MERCADOPAGO_ACCESS_TOKEN"],
    publicKey: env["MERCADOPAGO_PUBLIC_KEY"],
    webhookSecret: env["MERCADOPAGO_WEBHOOK_SECRET"],
    redisUrl: env["KV_REST_API_URL"] ?? env["UPSTASH_REDIS_REST_URL"],
    redisToken: env["KV_REST_API_TOKEN"] ?? env["UPSTASH_REDIS_REST_TOKEN"],
    siteUrl: env["SITE_URL"]?.replace(/\/$/, ""),
  };
  const complete =
    Object.values(config).every(Boolean) && Object.values(LINK_VARS).every((name) => env[name]);
  return complete ? (config as { [K in keyof typeof config]: string }) : null;
}

type Config = NonNullable<ReturnType<typeof readConfig>>;

type Order = {
  id: string;
  email: string;
  phone: string;
  bumps: BumpId[];
  totalCents: number;
  method: "pix" | "card";
  status: OrderStatus;
  createdAt: string;
  paymentId?: string;
  statusDetail?: string;
  paidAt?: string;
  emailedAt?: string;
  pix?: { qrCode: string; qrCodeBase64: string };
};

type Payment = {
  id: number | string;
  status: string;
  status_detail?: string;
  transaction_amount: number;
  currency_id?: string;
  external_reference?: string;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string } };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

async function redis(config: Config, command: (string | number)[]): Promise<unknown> {
  const response = await fetch(config.redisUrl, {
    method: "POST",
    headers: { authorization: `Bearer ${config.redisToken}` },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(`Banco de pedidos indisponível (${response.status})`);
  return ((await response.json()) as { result: unknown }).result;
}

async function loadOrder(config: Config, id: string) {
  const raw = await redis(config, ["GET", `pedido:${id}`]);
  return typeof raw === "string" ? (JSON.parse(raw) as Order) : null;
}

async function saveOrder(config: Config, order: Order) {
  const command: (string | number)[] = ["SET", `pedido:${order.id}`, JSON.stringify(order)];
  // Pedido pago é o registro do acesso vitalício: não expira.
  if (!order.paidAt) command.push("EX", UNPAID_TTL);
  await redis(config, command);
}

function mercadoPago(config: Config, path: string, init: RequestInit = {}) {
  return fetch(`${MP_API}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${config.token}`,
      "content-type": "application/json",
      ...init.headers,
    },
  });
}

export function mapStatus(status: string, detail?: string): OrderStatus {
  if (status === "approved") return "paid";
  if (status === "rejected") return "rejected";
  if (status === "refunded" || status === "charged_back") return "refunded";
  if (status === "cancelled") return detail === "expired" ? "expired" : "cancelled";
  return "pending";
}

function accessLinks(order: Order) {
  return [
    { title: PRODUCT.title, url: process.env[LINK_VARS.completo] ?? "" },
    ...ORDER_BUMPS.filter((bump) => order.bumps.includes(bump.id)).map((bump) => ({
      title: bump.title,
      url: process.env[LINK_VARS[bump.id]] ?? "",
    })),
  ];
}

function view(order: Order): OrderView {
  return {
    id: order.id,
    status: order.status,
    method: order.method,
    totalCents: order.totalCents,
    ...(order.statusDetail ? { statusDetail: order.statusDetail } : {}),
    ...(order.status === "pending" && order.pix ? { pix: order.pix } : {}),
    ...(order.status === "paid" ? { links: accessLinks(order) } : {}),
  };
}

/** E-mail opcional com os links. Uma falha aqui não desfaz o pagamento. */
async function sendAccessEmail(config: Config, order: Order) {
  const key = process.env["RESEND_API_KEY"];
  const from = process.env["EMAIL_REMETENTE"];
  if (!key || !from || order.emailedAt) return;
  const lines = accessLinks(order).map((link) => `${link.title}: ${link.url}`);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
        "idempotency-key": `acesso-${order.id}`,
      },
      body: JSON.stringify({
        from,
        to: order.email,
        subject: "Seu acesso ao Retrato em Crochê",
        text: `Pagamento confirmado!\n\n${lines.join("\n")}\n\nSeu pedido: ${config.siteUrl}/checkout?pedido=${order.id}`,
      }),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    order.emailedAt = new Date().toISOString();
    await saveOrder(config, order);
  } catch (error) {
    console.error("E-mail de acesso não enviado", order.id, error);
  }
}

/** Única porta para mudar o status: sempre a partir do pagamento consultado na API. */
async function applyPayment(config: Config, order: Order, payment: Payment) {
  const matches =
    payment.external_reference === order.id &&
    Math.round(payment.transaction_amount * 100) === order.totalCents &&
    (payment.currency_id ?? "BRL") === "BRL" &&
    (!order.paymentId || order.paymentId === String(payment.id));
  if (!matches) {
    console.error("Pagamento não confere com o pedido", order.id, payment.id);
    return order;
  }
  const next = mapStatus(payment.status, payment.status_detail);
  if (order.status === "refunded" || (order.status === "paid" && next !== "refunded")) {
    await sendAccessEmailIfPaid(config, order);
    return order;
  }
  order.paymentId = String(payment.id);
  order.status = next;
  if (payment.status_detail) order.statusDetail = payment.status_detail;
  if (next === "paid") order.paidAt = new Date().toISOString();
  const data = payment.point_of_interaction?.transaction_data;
  if (data?.qr_code && data.qr_code_base64) {
    order.pix = { qrCode: data.qr_code, qrCodeBase64: data.qr_code_base64 };
  }
  await saveOrder(config, order);
  await sendAccessEmailIfPaid(config, order);
  return order;
}

async function sendAccessEmailIfPaid(config: Config, order: Order) {
  if (order.status === "paid") await sendAccessEmail(config, order);
}

async function fetchPayment(config: Config, id: string) {
  const response = await mercadoPago(config, `/v1/payments/${encodeURIComponent(id)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Consulta do pagamento falhou (${response.status})`);
  return (await response.json()) as Payment;
}

const createSchema = z
  .object({
    orderId: z.uuid(),
    email: z.string().max(200).refine(isValidEmail),
    phone: z.string().max(30).refine(isValidPhone),
    bumps: z.array(z.enum(["fe", "natal", "bebe", "papelaria"])).max(4),
    method: z.enum(["pix", "card"]),
    card: z
      .object({
        token: z.string().min(8).max(200),
        paymentMethodId: z.string().max(40),
        issuerId: z.string().max(40).optional(),
        installments: z.number().int().min(1).max(12),
        identification: z
          .object({ type: z.string().max(10), number: z.string().max(20) })
          .optional(),
      })
      .optional(),
  })
  .refine((data) => data.method === "pix" || data.card);

async function rateLimited(config: Config, request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "sem-ip";
  const key = `limite:${ip}`;
  await redis(config, ["SET", key, 0, "EX", 600, "NX"]);
  return Number(await redis(config, ["INCR", key])) > 10;
}

export async function createPayment(request: Request) {
  const config = readConfig();
  if (!config) return json({ error: "Pagamento ainda em configuração." }, 503);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Confira os dados informados." }, 400);
  const input = parsed.data;

  try {
    if (await rateLimited(config, request)) {
      return json({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429);
    }
    const bumps = [...new Set(input.bumps)].sort();
    let order: Order = {
      id: input.orderId,
      email: input.email.trim().toLowerCase(),
      phone: input.phone.replace(/\D/g, ""),
      bumps,
      totalCents: totalCents(bumps),
      method: input.method,
      status: "pending",
      createdAt: new Date().toISOString(),
    };
    const created = await redis(config, [
      "SET",
      `pedido:${order.id}`,
      JSON.stringify(order),
      "EX",
      UNPAID_TTL,
      "NX",
    ]);
    if (created !== "OK") {
      const existing = await loadOrder(config, order.id);
      const same =
        existing &&
        existing.email === order.email &&
        existing.totalCents === order.totalCents &&
        existing.method === order.method &&
        existing.bumps.join() === order.bumps.join();
      if (!existing || !same) return json({ error: "Pedido duplicado. Tente novamente." }, 409);
      if (existing.paymentId || existing.status !== "pending") return json(view(existing));
      order = existing; // tentativa anterior sem resposta: repete com a mesma chave
    }

    const amount = order.totalCents / 100;
    const card = input.method === "card" ? input.card : undefined;
    const response = await mercadoPago(config, "/v1/payments", {
      method: "POST",
      headers: { "x-idempotency-key": order.id },
      body: JSON.stringify({
        transaction_amount: amount,
        description: PRODUCT.title,
        external_reference: order.id,
        notification_url: `${config.siteUrl}/api/webhooks/mercadopago?source_news=webhooks`,
        ...(card
          ? {
              token: card.token,
              payment_method_id: card.paymentMethodId,
              ...(card.issuerId ? { issuer_id: card.issuerId } : {}),
              installments: card.installments,
              payer: {
                email: order.email,
                ...(card.identification ? { identification: card.identification } : {}),
              },
            }
          : {
              payment_method_id: "pix",
              date_of_expiration: new Date(Date.now() + PIX_MINUTES * 60_000)
                .toISOString()
                .replace("Z", "+00:00"),
              payer: { email: order.email },
            }),
      }),
    });

    if (!response.ok) {
      // Só o status vai para o log: o corpo pode conter dados do comprador.
      console.error("Mercado Pago recusou a criação", response.status, order.id);
      if (response.status < 500) {
        order.status = "error";
        await saveOrder(config, order);
        return json(view(order), 200);
      }
      return json({ error: "Não foi possível gerar a cobrança. Tente novamente." }, 502);
    }
    return json(view(await applyPayment(config, order, (await response.json()) as Payment)));
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível gerar a cobrança. Tente novamente." }, 502);
  }
}

export async function readPayment(request: Request) {
  const config = readConfig();
  const id = new URL(request.url).searchParams.get("pedido");
  if (!id) return json({ enabled: Boolean(config), publicKey: config?.publicKey ?? null });
  if (!config || !z.uuid().safeParse(id).success) return json({ error: "Não encontrado." }, 404);
  try {
    let order = await loadOrder(config, id);
    if (!order) return json({ error: "Não encontrado." }, 404);
    // Consulta a API também: cobre um webhook atrasado.
    if (order.paymentId && (order.status === "pending" || order.status === "paid")) {
      const payment = await fetchPayment(config, order.paymentId);
      if (payment) order = await applyPayment(config, order, payment);
    }
    return json(view(order));
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível consultar o pedido." }, 502);
  }
}

export function validSignature(
  secret: string,
  signature: string | null,
  requestId: string | null,
  dataId: string | null,
) {
  const parts = Object.fromEntries(
    (signature ?? "").split(",").map((part) => part.split("=").map((value) => value.trim())),
  ) as Record<string, string | undefined>;
  const ts = parts["ts"];
  const hash = parts["v1"];
  if (!ts || !hash) return false;
  const manifest = `${dataId ? `id:${dataId.toLowerCase()};` : ""}${requestId ? `request-id:${requestId};` : ""}ts:${ts};`;
  const expected = Buffer.from(createHmac("sha256", secret).update(manifest).digest("hex"));
  const received = Buffer.from(hash);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function handleWebhook(request: Request) {
  const config = readConfig();
  if (!config) return json({ error: "Pagamento desligado." }, 503);
  const url = new URL(request.url);
  const dataId = url.searchParams.get("data.id");
  const valid = validSignature(
    config.webhookSecret,
    request.headers.get("x-signature"),
    request.headers.get("x-request-id"),
    dataId,
  );
  if (!valid) return json({ error: "Assinatura inválida." }, 401);
  if (url.searchParams.get("type") !== "payment" || !dataId) return json({ ignored: true });
  try {
    const payment = await fetchPayment(config, dataId);
    const reference = payment?.external_reference;
    if (!payment || !reference) return json({ ignored: true });
    const order = await loadOrder(config, reference);
    if (order) await applyPayment(config, order, payment);
    return json({ received: true });
  } catch (error) {
    console.error(error);
    return json({ error: "Falha ao processar." }, 500); // o Mercado Pago tenta de novo
  }
}
