// @vitest-environment node
import { createHmac, randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createPayment, handleWebhook, readPayment } from "@/lib/pagamentos.server";

const db = new Map<string, string>();
const payments = new Map<string, Record<string, unknown>>();
const sent: Record<string, unknown>[] = [];

async function fakeFetch(input: string | URL | Request, init: RequestInit = {}) {
  const url = String(input);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  if (url === "https://redis.test") {
    const [command, key, value, ...rest] = JSON.parse(String(init.body));
    if (command === "GET") return reply({ result: db.get(key) ?? null });
    if (command === "INCR") {
      db.set(key, String(Number(db.get(key) ?? 0) + 1));
      return reply({ result: Number(db.get(key)) });
    }
    if (rest.includes("NX") && db.has(key)) return reply({ result: null });
    db.set(key, String(value));
    return reply({ result: "OK" });
  }
  if (url.endsWith("/v1/payments")) {
    const body = JSON.parse(String(init.body));
    sent.push(body);
    const payment = {
      id: 1000 + sent.length,
      status: body.token === "token-recusado" ? "rejected" : "pending",
      transaction_amount: body.transaction_amount,
      currency_id: "BRL",
      external_reference: body.external_reference,
      point_of_interaction: { transaction_data: { qr_code: "000201", qr_code_base64: "aW1n" } },
    };
    payments.set(String(payment.id), payment);
    return reply(payment, 201);
  }
  const payment = payments.get(url.split("/").pop() ?? "");
  return payment ? reply(payment) : reply({}, 404);
}

const post = (body: object) =>
  createPayment(
    new Request("https://site.test/api/pagamentos", { method: "POST", body: JSON.stringify(body) }),
  );
const order = (extra: object = {}) => ({
  orderId: randomUUID(),
  email: "cliente@example.com",
  phone: "(99) 99999-9999",
  bumps: ["fe", "papelaria"],
  method: "pix",
  ...extra,
});
const status = async (id: string) =>
  (await readPayment(new Request(`https://site.test/api/pagamentos?pedido=${id}`))).json();

function webhook(paymentId: string, secret = "segredo") {
  const hash = createHmac("sha256", secret)
    .update(`id:${paymentId};request-id:r1;ts:1;`)
    .digest("hex");
  return handleWebhook(
    new Request(`https://site.test/api/webhooks/mercadopago?type=payment&data.id=${paymentId}`, {
      method: "POST",
      headers: { "x-signature": `ts=1,v1=${hash}`, "x-request-id": "r1" },
    }),
  );
}

beforeEach(() => {
  db.clear();
  payments.clear();
  sent.length = 0;
  vi.stubGlobal("fetch", fakeFetch);
  const env = {
    MERCADOPAGO_ACCESS_TOKEN: "t",
    MERCADOPAGO_PUBLIC_KEY: "p",
    MERCADOPAGO_WEBHOOK_SECRET: "segredo",
    KV_REST_API_URL: "https://redis.test",
    KV_REST_API_TOKEN: "k",
    SITE_URL: "https://site.test",
    LINK_ACESSO_COMPLETO: "https://entrega.test/completo",
    LINK_PACK_FE: "https://entrega.test/fe",
    LINK_PACK_NATAL: "https://entrega.test/natal",
    LINK_PACK_BEBE: "https://entrega.test/bebe",
    LINK_PAPELARIA: "https://entrega.test/papelaria",
  };
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pagamentos", () => {
  it("fica desligado se faltar um link de entrega", async () => {
    vi.stubEnv("LINK_PACK_FE", "");
    expect((await post(order())).status).toBe(503);
    expect(sent).toHaveLength(0);
  });

  it("calcula o valor no servidor e não libera acesso só por criar a cobrança", async () => {
    const result = await (await post(order({ total: 1 }))).json();
    expect(sent[0]?.["transaction_amount"]).toBe(38.7);
    expect(result).toMatchObject({
      status: "pending",
      totalCents: 3870,
      pix: { qrCode: "000201" },
    });
    expect(result.links).toBeUndefined();
  });

  it("não cria duas cobranças para o mesmo pedido", async () => {
    const body = order();
    await post(body);
    await post(body);
    expect(sent).toHaveLength(1);
  });

  it("libera só os itens comprados depois do webhook aprovado, e tira no reembolso", async () => {
    const body = order();
    await post(body);
    const payment = payments.get("1001")!;
    payment["status"] = "approved";
    expect((await webhook("1001")).status).toBe(200);
    const paid = await status(body.orderId);
    expect(paid.status).toBe("paid");
    expect(paid.links.map((link: { url: string }) => link.url)).toEqual([
      "https://entrega.test/completo",
      "https://entrega.test/fe",
      "https://entrega.test/papelaria",
    ]);
    payment["status"] = "refunded";
    await webhook("1001");
    const refunded = await status(body.orderId);
    expect(refunded.status).toBe("refunded");
    expect(refunded.links).toBeUndefined();
  });

  it("rejeita assinatura falsa e valor adulterado", async () => {
    const body = order();
    await post(body);
    const payment = payments.get("1001")!;
    payment["status"] = "approved";
    expect((await webhook("1001", "errado")).status).toBe(401);
    payment["transaction_amount"] = 1;
    await webhook("1001");
    expect((await status(body.orderId)).status).toBe("pending");
  });

  it("mostra cartão recusado", async () => {
    const card = { token: "token-recusado", paymentMethodId: "visa", installments: 1 };
    const result = await (await post(order({ method: "card", card }))).json();
    expect(result.status).toBe("rejected");
  });
});
