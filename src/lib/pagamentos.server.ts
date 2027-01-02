import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

import {
  ORDER_BUMPS,
  PLANS,
  isValidCpf,
  isValidEmail,
  isValidName,
  isValidPhone,
  totalCents,
  type BumpId,
  type OrderStatus,
  type OrderView,
  type PlanId,
} from "./catalog";
import { accessUrl } from "./entrega.server";
import { sendAccess, packBumps, unpackBumps } from "./email.server";
import { sendPurchase } from "./meta.server";
import { sendSale } from "./utmify.server";

export const API = "https://api.cakto.com.br/public_api";
/**
 * A API da Cakto aceita UM item por cobrança, então cada total tem uma oferta própria.
 * Os adicionais custam o mesmo: a posição na lista é a quantidade marcada (0 a 4).
 * Se o preço de um adicional mudar, mude também as ofertas na Cakto.
 */
export const CAKTO: Record<
  PlanId,
  { productId: string; link: string; offers: readonly string[]; offOffer?: string }
> = {
  essencial: {
    productId: "1723a70c-ec07-4154-aa0e-d406e679c094",
    link: "LINK_ACESSO_ESSENCIAL",
    offers: ["rjj2t7e", "hues878", "3ajvsak", "d4okb9r", "ievpqv6"],
  },
  completo: {
    productId: "189439cf-c4af-40e0-956e-2aa648c627ee",
    link: "LINK_ACESSO_COMPLETO",
    offers: ["6jpywkd", "zjhh5wa", "tv2dyyg", "st66935", "8vmb5in"],
    offOffer: "7pfy4rt",
  },
  colecao: {
    productId: "0e38a8f9-f94c-4659-b774-ca1f447a0398",
    link: "LINK_COLECAO",
    offers: ["37nro9o"],
    offOffer: "roh56kb",
  },
  negocio: {
    productId: "fa3c2af8-41a1-4634-a2bc-ebdff1a591f0",
    link: "LINK_NEGOCIO",
    offers: ["39q7nyw"],
    offOffer: "siivnh3",
  },
};

const BUMP_LINKS: Record<BumpId, string> = {
  fe: "LINK_PACK_FE",
  natal: "LINK_PACK_NATAL",
  bebe: "LINK_PACK_BEBE",
  papelaria: "LINK_PAPELARIA",
};

/** Sem chave da API e sem link de entrega o pagamento fica desligado. */
export function readConfig() {
  const clientId = process.env["CAKTO_CLIENT_ID"];
  const clientSecret = process.env["CAKTO_CLIENT_SECRET"];
  if (!clientId || !clientSecret || !process.env["LINK_ACESSO_COMPLETO"]) return null;
  return { clientId, clientSecret, sdkClientId: process.env["CAKTO_SDK_CLIENT_ID"] || null };
}

type Config = NonNullable<ReturnType<typeof readConfig>>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

let cachedToken: { clientId: string; value: string; expires: number } | undefined;

export async function accessToken(config: Config) {
  if (cachedToken?.clientId === config.clientId && cachedToken.expires > Date.now()) {
    return cachedToken.value;
  }
  const response = await fetch(`${API}/token/`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
    }).toString(),
  });
  if (!response.ok) throw new Error(`Autenticação na Cakto falhou (${response.status})`);
  const data = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    clientId: config.clientId,
    value: data.access_token,
    expires: Date.now() + (data.expires_in - 60) * 1000,
  };
  return data.access_token;
}

/** O pedido não é guardado aqui: a referência assinada diz o que foi comprado. */
type Reference = {
  id: string;
  method: "pix" | "card";
  plan?: PlanId;
  bumps: BumpId[];
  off?: boolean;
};

const sign = (config: Config, payload: string) =>
  createHmac("sha256", config.clientSecret).update(payload).digest("base64url");

export function makeReference(secret: string, data: Reference) {
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${payload}.${createHmac("sha256", secret).update(payload).digest("base64url")}`;
}

function readReference(config: Config, value: string): Reference | null {
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(config, payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  return JSON.parse(Buffer.from(payload, "base64url").toString()) as Reference;
}

export function mapStatus(status: string): OrderStatus {
  if (status === "paid" || status === "refund_requested" || status === "in_protest") return "paid";
  if (["refused", "declined", "blocked", "acquirer_error"].includes(status)) return "rejected";
  if (status === "canceled") return "cancelled";
  if (["refunded", "chargedback", "prechargeback", "MED"].includes(status)) {
    return "refunded";
  }
  return "pending";
}

function view(config: Config, reference: Reference, status: OrderStatus, pixCode?: string) {
  const plan = reference.plan ?? "completo";
  const links = [
    {
      title: PLANS[plan].title,
      url: accessUrl(plan, reference.id) ?? process.env[CAKTO[plan].link] ?? "",
    },
    ...ORDER_BUMPS.filter((bump) => reference.bumps.includes(bump.id)).map((bump) => ({
      title: bump.title,
      url: accessUrl(bump.id, reference.id) ?? process.env[BUMP_LINKS[bump.id]] ?? "",
    })),
  ];
  return {
    id: reference.id,
    ref: makeReference(config.clientSecret, reference),
    status,
    method: reference.method,
    plan,
    totalCents: totalCents(reference.bumps, plan, reference.off),
    ...(pixCode && status === "pending" ? { pixCode } : {}),
    ...(status === "paid" ? { links } : {}),
  } satisfies OrderView;
}

const createSchema = z
  .object({
    orderId: z.uuid(),
    name: z.string().max(120).refine(isValidName),
    email: z.string().max(200).refine(isValidEmail),
    phone: z.string().max(30).refine(isValidPhone),
    cpf: z.string().max(20).refine(isValidCpf),
    fingerprint: z.string().min(8).max(100),
    bumps: z.array(z.enum(["fe", "natal", "bebe", "papelaria"])).max(4),
    method: z.enum(["pix", "card"]),
    plan: z.enum(["essencial", "completo", "colecao", "negocio"]).default("completo"),
    off: z.boolean().optional(),
    utm: z
      .object({
        utm_source: z.string().max(255),
        utm_medium: z.string().max(255),
        utm_campaign: z.string().max(255),
        utm_term: z.string().max(255),
        utm_content: z.string().max(255),
        sck: z.string().max(255),
      })
      .partial()
      .optional(),
    card: z
      .object({ token: z.string().min(4).max(300), antifraud: z.string().min(4).max(200) })
      .optional(),
  })
  .refine((data) => data.method === "pix" || data.card);

// Freio simples contra teste de cartões. Vale por instância do servidor.
const attempts = new Map<string, { count: number; until: number }>();

function rateLimited(ip: string) {
  const now = Date.now();
  const current = attempts.get(ip);
  if (!current || current.until < now) {
    attempts.set(ip, { count: 1, until: now + 10 * 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 10;
}

export async function createPayment(request: Request) {
  const config = readConfig();
  if (!config) return json({ error: "Pagamento ainda em configuração." }, 503);
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Confira os dados informados." }, 400);
  const input = parsed.data;

  const bumps = [...new Set(input.bumps)].sort();
  const plan = CAKTO[input.plan];
  if (!process.env[plan.link] && !accessUrl(input.plan, input.orderId))
    return json({ error: "Este plano ainda não está disponível." }, 503);
  if (input.off && (!plan.offOffer || bumps.length)) {
    return json({ error: "Este desconto não está disponível." }, 400);
  }
  const offerId = input.off ? plan.offOffer : plan.offers[bumps.length];
  if (!offerId || bumps.some((id) => !process.env[BUMP_LINKS[id]])) {
    return json({ error: "Este adicional ainda não está disponível. Desmarque para pagar." }, 400);
  }
  // Na Vercel, o primeiro endereço é o do comprador (a Cakto usa no antifraude).
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (rateLimited(ip)) return json({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429);

  const digits = input.phone.replace(/\D/g, "");
  try {
    const response = await fetch(`${API}/payments/`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${await accessToken(config)}`,
        "content-type": "application/json",
        "x-idempotency-key": input.orderId,
      },
      body: JSON.stringify({
        paymentMethod: input.method === "pix" ? "pix" : "credit_card",
        customer: {
          name: input.name.trim(),
          email: input.email.trim().toLowerCase(),
          phone: digits.length <= 11 ? `55${digits}` : digits,
          fingerprint: input.fingerprint,
          docType: "cpf",
          docNumber: input.cpf.replace(/\D/g, ""),
          ...(ip ? { ip } : {}),
        },
        items: [{ offerId, quantity: 1 }],
        // Origem do anúncio (aparece no painel) e adicionais, usados no e-mail de acesso.
        metadata: { ...input.utm, ...(bumps.length ? { sck: packBumps(bumps) } : {}) },
        ...(input.method === "pix"
          ? { pixExpiresIn: 1800 }
          : {
              card: { token: input.card?.token },
              installments: 1,
              antifraud_profiling_attempt_reference: input.card?.antifraud,
            }),
      }),
    });
    if (!response.ok) {
      // O corpo pode repetir dados do comprador: e-mails e números longos saem mascarados.
      const detail = (await response.text().catch(() => ""))
        .replace(/[^\s"@]+@[^\s"@]+/g, "[email]")
        .replace(/\d{6,}/g, "[numero]")
        .slice(0, 500);
      console.error(`Cakto recusou a cobrança ${response.status} ${detail}`);
      return json(
        { error: "Não foi possível gerar a cobrança. Confira os dados e tente novamente." },
        response.status < 500 ? 400 : 502,
      );
    }
    const payment = (await response.json()) as {
      id: string;
      status: string;
      createdAt?: string;
      pix?: { qrCode?: string };
    };
    const reference: Reference = {
      id: payment.id,
      method: input.method,
      plan: input.plan,
      bumps,
      ...(input.off ? { off: true } : {}),
    };
    const status = mapStatus(payment.status);
    // Venda aprovada ou recusada já na criação (cartão) também é informada.
    await sendSale({
      orderId: payment.id,
      status: status === "paid" ? "paid" : status === "rejected" ? "refused" : "waiting_payment",
      method: input.method,
      plan: input.plan,
      cents: totalCents(bumps, input.plan, input.off),
      createdAt: payment.createdAt,
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: digits,
      document: input.cpf,
      ip,
      utm: input.utm,
    });
    return json(view(config, reference, status, payment.pix?.qrCode));
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível gerar a cobrança. Tente novamente." }, 502);
  }
}

export async function readPayment(request: Request) {
  const config = readConfig();
  const value = new URL(request.url).searchParams.get("pedido");
  if (!value) {
    return json({
      enabled: Boolean(config),
      sdkClientId: config?.sdkClientId ?? null,
      pixelId: process.env["META_PIXEL_ID"] ?? null,
    });
  }
  const reference = config && readReference(config, value);
  if (!config || !reference) return json({ error: "Não encontrado." }, 404);
  try {
    const response = await fetch(`${API}/orders/${encodeURIComponent(reference.id)}/`, {
      headers: { authorization: `Bearer ${await accessToken(config)}` },
    });
    if (!response.ok) throw new Error(`Consulta do pedido falhou (${response.status})`);
    const order = (await response.json()) as {
      status: string;
      baseAmount?: string;
      product?: { id?: string };
      paidAt?: string | null;
      customer?: { email?: string; phone?: string };
    };
    // Só libera se o produto e o valor na Cakto forem os do pedido.
    const matches =
      order.product?.id === CAKTO[reference.plan ?? "completo"].productId &&
      Math.round(Number(order.baseAmount) * 100) ===
        totalCents(reference.bumps, reference.plan ?? "completo", reference.off);
    if (!matches) {
      console.error("Pedido não confere", reference.id);
      return json(view(config, reference, "pending"));
    }
    if (order.status === "paid") {
      await sendPurchase(
        {
          id: reference.id,
          cents: totalCents(reference.bumps, reference.plan ?? "completo", reference.off),
          paidAt: order.paidAt,
          email: order.customer?.email,
          phone: order.customer?.phone,
        },
        request,
      );
    }
    return json(view(config, reference, mapStatus(order.status)));
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível consultar o pedido." }, 502);
  }
}

/**
 * Aviso de compra aprovada da Cakto, para contar a venda de quem fechou a página.
 * O corpo só indica QUAL pedido olhar: status, produto e valor vêm da API da Cakto.
 */
export async function handleWebhook(request: Request) {
  const config = readConfig();
  const body = z
    .object({ data: z.object({ id: z.uuid() }) })
    .safeParse(await request.json().catch(() => null));
  if (!config || !body.success) return json({ ok: false }, 400);
  try {
    const response = await fetch(`${API}/orders/${body.data.data.id}/`, {
      headers: { authorization: `Bearer ${await accessToken(config)}` },
    });
    if (response.status === 404) return json({ ok: false }, 404);
    if (!response.ok) throw new Error(`Consulta do pedido falhou (${response.status})`);
    const order = (await response.json()) as {
      id: string;
      status: string;
      baseAmount?: string;
      fees?: string;
      paymentMethod?: string;
      createdAt?: string;
      utm_source?: string | null;
      utm_campaign?: string | null;
      utm_medium?: string | null;
      utm_content?: string | null;
      utm_term?: string | null;
      paidAt?: string | null;
      sck?: string | null;
      product?: { id?: string };
      customer?: { name?: string; email?: string; phone?: string };
    };
    // A conta tem outros produtos: só os deste site contam.
    const plan = (Object.keys(CAKTO) as PlanId[]).find(
      (id) => CAKTO[id].productId === order.product?.id,
    );
    if (plan && order.status === "paid") {
      await sendPurchase({
        id: order.id,
        cents: Math.round(Number(order.baseAmount) * 100),
        paidAt: order.paidAt,
        email: order.customer?.email,
        phone: order.customer?.phone,
      });
      await sendSale({
        orderId: order.id,
        status: "paid",
        method: order.paymentMethod === "pix" ? "pix" : "card",
        plan,
        cents: Math.round(Number(order.baseAmount) * 100),
        feeCents: Math.round(Number(order.fees ?? 0) * 100),
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        name: order.customer?.name,
        email: order.customer?.email,
        phone: order.customer?.phone,
        // O `sck` guarda os adicionais do site: não é origem de anúncio.
        utm: {
          utm_source: order.utm_source,
          utm_campaign: order.utm_campaign,
          utm_medium: order.utm_medium,
          utm_content: order.utm_content,
          utm_term: order.utm_term,
        },
      });
      // Por último: se o e-mail falhar, a Cakto recebe erro e o aviso pode ser repetido.
      await sendAccess({
        orderId: order.id,
        plan,
        bumps: unpackBumps(order.sck),
        email: order.customer?.email,
        name: order.customer?.name,
      });
    }
    return json({ ok: true });
  } catch (error) {
    console.error(error);
    return json({ ok: false }, 502);
  }
}
