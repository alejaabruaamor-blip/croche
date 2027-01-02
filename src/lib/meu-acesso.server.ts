// Área de acesso: a cliente informa e-mail e CPF da compra e recebe tudo o que já pagou.
import { z } from "zod";

import { ORDER_BUMPS, PLANS, isValidCpf, isValidEmail, type PlanId } from "./catalog";
import { unpackBumps } from "./email.server";
import { accessUrl, type Item } from "./entrega.server";
import { API, CAKTO, accessToken, mapStatus, readConfig } from "./pagamentos.server";

// Antes desta data os adicionais não eram gravados no pedido. Quem pagou algum recebe todos,
// porque não dá para saber qual foi e a cliente não pode ficar sem o que comprou.
const BUMPS_SINCE = Date.parse("2027-01-02T08:15:00Z");

const schema = z.object({
  email: z.string().max(200).refine(isValidEmail),
  cpf: z.string().max(20).refine(isValidCpf),
});

type Order = {
  id: string;
  status: string;
  baseAmount?: string;
  createdAt?: string;
  sck?: string | null;
  product?: { id?: string };
  customer?: { email?: string | null; docNumber?: string | null };
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Freio contra quem fica tentando CPFs. Vale por instância do servidor.
const attempts = new Map<string, { count: number; until: number }>();
function rateLimited(key: string) {
  const now = Date.now();
  const current = attempts.get(key);
  if (!current || current.until < now) {
    attempts.set(key, { count: 1, until: now + 10 * 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 10;
}

const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "");

export async function findAccess(request: Request) {
  const config = readConfig();
  if (!config) return json({ error: "Acesso ainda em configuração." }, 503);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Confira o e-mail e o CPF." }, 400);
  const email = parsed.data.email.trim().toLowerCase();
  const cpf = digits(parsed.data.cpf);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (rateLimited(`ip:${ip}`) || rateLimited(`email:${email}`)) {
    return json({ error: "Muitas tentativas. Aguarde alguns minutos." }, 429);
  }

  try {
    const query = new URLSearchParams({
      customer: email,
      status: "paid,refund_requested,in_protest",
      ordering: "-createdAt",
      limit: "50",
    });
    const response = await fetch(`${API}/orders/?${query}`, {
      headers: { authorization: `Bearer ${await accessToken(config)}` },
    });
    if (!response.ok) throw new Error(`Busca de pedidos falhou (${response.status})`);
    const { results, data } = (await response.json()) as { results?: Order[]; data?: Order[] };

    const found = new Map<Item, { title: string; url: string }>();
    const add = (item: Item, title: string, orderId: string) => {
      const url = accessUrl(item, orderId);
      if (url && !found.has(item)) found.set(item, { title, url });
    };
    for (const order of results ?? data ?? []) {
      // A busca da Cakto pode ser aproximada: e-mail e CPF têm de ser idênticos.
      if (order.customer?.email?.trim().toLowerCase() !== email) continue;
      if (digits(order.customer.docNumber) !== cpf) continue;
      if (mapStatus(order.status) !== "paid") continue;
      const plan = (Object.keys(CAKTO) as PlanId[]).find(
        (id) => CAKTO[id].productId === order.product?.id,
      );
      if (!plan) continue;
      add(plan, PLANS[plan].title, order.id);
      let bumps = unpackBumps(order.sck);
      const paidExtra = Math.round(Number(order.baseAmount) * 100) > PLANS[plan].cents;
      if (!bumps.length && paidExtra && Date.parse(order.createdAt ?? "") < BUMPS_SINCE) {
        bumps = ORDER_BUMPS.map((bump) => bump.id);
      }
      for (const bump of ORDER_BUMPS) {
        if (bumps.includes(bump.id)) add(bump.id, bump.title, order.id);
      }
    }
    if (!found.size) {
      return json(
        { error: "Não achamos compra aprovada com esse e-mail e CPF. Confira os dados." },
        404,
      );
    }
    // O plano principal primeiro, depois adicionais e ofertas extras.
    const order: Item[] = ["completo", "essencial", "colecao", "negocio"];
    const rank = (item: Item) => (order.includes(item) ? order.indexOf(item) : order.length);
    const links = [...found].sort(([a], [b]) => rank(a) - rank(b)).map(([, link]) => link);
    return json({ links });
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível consultar agora. Tente novamente." }, 502);
  }
}
