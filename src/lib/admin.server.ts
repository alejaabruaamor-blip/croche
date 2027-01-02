import { createHash, timingSafeEqual } from "node:crypto";

import { ORDER_BUMPS, PLANS, type PlanId } from "./catalog";
import { CAKTO, accessToken, mapStatus, readConfig, API } from "./pagamentos.server";

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });

const hash = (value: string) => createHash("sha256").update(value).digest();

/** O navegador envia a senha codificada (cabeçalho não aceita acento). */
function decode(value: string | null) {
  try {
    return decodeURIComponent(value ?? "");
  } catch {
    return "";
  }
}

// Freio contra tentativa de adivinhar a senha. Vale por instância do servidor.
const failures = new Map<string, { count: number; until: number }>();

type CaktoOrder = {
  id: string;
  status: string;
  baseAmount?: string;
  fees?: string | null;
  commissions?: { type?: string; commissionValue?: number | string }[];
  releaseDate?: string | null;
  paymentMethod?: string;
  createdAt: string;
  customer?: { name?: string; email?: string; phone?: string };
  utm_source?: string | null;
  utm_campaign?: string | null;
};

export type AdminOrder = {
  id: string;
  status: ReturnType<typeof mapStatus>;
  method: string;
  /** Valor da venda (bruto), taxa da Cakto e o que sobra para você. */
  cents: number;
  fee: number;
  net: number;
  /** Quando o dinheiro libera para saque. */
  releaseAt: string;
  /** Pago, mas com reembolso ou contestação em aberto. */
  dispute: boolean;
  createdAt: string;
  plan: PlanId;
  bumps: number;
  name: string;
  email: string;
  phone: string;
  source: string;
  campaign: string;
};

/** Saldo da conta inteira na Cakto (inclui outros produtos). Em centavos. */
export type Balance = { available: number; pending: number; reserved: number };

export type AdminData = {
  balance: Balance | null;
  /** Inclui o período anterior, para o painel comparar. */
  orders: AdminOrder[];
  /** Primeiro dia do período escolhido e dia de hoje (AAAA-MM-DD, Brasília). */
  from: string;
  today: string;
  truncated: boolean;
  pixel: boolean;
};

/** Data (AAAA-MM-DD) no horário de Brasília, `days - 1` dias atrás. */
export function since(days: number, now = new Date()) {
  const day = new Date(now.getTime() - (days - 1) * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(day);
}

/** Devolve a resposta de recusa, ou nada quando a senha confere. */
export function checkPassword(request: Request) {
  const password = process.env["ADMIN_SENHA"] ?? "";
  if (password.length < 10) return json({ error: "Painel ainda não configurado." }, 503);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const now = Date.now();
  const failed = failures.get(ip);
  if (failed && failed.until > now && failed.count >= 8) {
    return json({ error: "Muitas tentativas. Aguarde 15 minutos." }, 429);
  }
  if (!timingSafeEqual(hash(decode(request.headers.get("x-admin-senha"))), hash(password))) {
    const current = failed && failed.until > now ? failed : { count: 0, until: now + 15 * 60_000 };
    current.count += 1;
    failures.set(ip, current);
    return json({ error: "Senha incorreta." }, 401);
  }
  return null;
}

const toCents = (value: unknown) => Math.round(Number(value ?? 0) * 100) || 0;

/** O líquido é a comissão de produtor informada pela Cakto; sem ela, valor menos taxa. */
function money(order: CaktoOrder) {
  const cents = toCents(order.baseAmount);
  const fee = toCents(order.fees);
  const producer = order.commissions?.find((item) => item.type === "producer");
  const net = producer?.commissionValue != null ? toCents(producer.commissionValue) : cents - fee;
  return { cents, fee, net };
}

/** O saldo é um extra: se falhar, o painel abre sem ele. */
async function readBalance(authorization: string): Promise<Balance | null> {
  try {
    const response = await fetch(`${API}/balance/`, { headers: { authorization } });
    if (!response.ok) throw new Error(`Saldo indisponível (${response.status})`);
    const body = (await response.json()) as Record<string, unknown>;
    if (body["available"] == null) return null;
    return {
      available: toCents(body["available"]),
      pending: toCents(body["pending"]),
      reserved: toCents(body["reserved"]),
    };
  } catch (error) {
    console.error(error);
    return null;
  }
}

export async function readAdmin(request: Request) {
  const denied = checkPassword(request);
  if (denied) return denied;

  const config = readConfig();
  if (!config) return json({ error: "Pagamento ainda em configuração." }, 503);
  const days = Number(new URL(request.url).searchParams.get("dias"));
  const period = [1, 7, 30, 90].includes(days) ? days : 7;
  // Busca o período anterior também (e ao menos 7 dias, para o gráfico).
  const start = since(Math.max(period * 2, 7));

  try {
    const authorization = `Bearer ${await accessToken(config)}`;
    let truncated = false;
    const orders: AdminOrder[] = [];
    // A conta tem outros produtos: busca só os deste site.
    for (const plan of Object.keys(CAKTO) as PlanId[]) {
      for (let page = 1; page <= 10; page += 1) {
        const query = new URLSearchParams({
          product: CAKTO[plan].productId,
          createdAt__gte: `${start}T00:00:00-03:00`,
          ordering: "-createdAt",
          limit: "100",
          page: String(page),
        });
        const response = await fetch(`${API}/orders/?${query}`, { headers: { authorization } });
        if (!response.ok) throw new Error(`Lista de pedidos falhou (${response.status})`);
        const body = (await response.json()) as { results: CaktoOrder[]; next?: string | null };
        for (const order of body.results) {
          const { cents, fee, net } = money(order);
          orders.push({
            id: order.id,
            status: mapStatus(order.status),
            method: order.paymentMethod === "pix" ? "Pix" : "Cartão",
            cents,
            fee,
            net,
            releaseAt: order.releaseDate ?? "",
            dispute: order.status === "refund_requested" || order.status === "in_protest",
            createdAt: order.createdAt,
            plan,
            bumps: Math.max(
              0,
              Math.min(
                ORDER_BUMPS.length,
                Math.round((cents - PLANS[plan].cents) / ORDER_BUMPS[0].cents),
              ),
            ),
            name: order.customer?.name ?? "",
            email: order.customer?.email ?? "",
            phone: order.customer?.phone ?? "",
            source: order.utm_source ?? "",
            campaign: order.utm_campaign ?? "",
          });
        }
        if (!body.next) break;
        if (page === 10) truncated = true;
      }
    }
    orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return json({
      balance: await readBalance(authorization),
      orders,
      from: since(period),
      today: since(1),
      truncated,
      pixel: Boolean(process.env["META_PIXEL_ID"]),
    } satisfies AdminData);
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível consultar a Cakto." }, 502);
  }
}
