// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { PlanId } from "@/lib/catalog";
import { CAKTO, createPayment, makeReference, readPayment } from "@/lib/pagamentos.server";

const sent: { headers: Record<string, string>; body: Record<string, unknown> }[] = [];
let order = { status: "waiting_payment", baseAmount: "29.90", product: { id: "" } };

async function fakeFetch(input: string | URL | Request, init: RequestInit = {}) {
  const url = String(input);
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  if (url.endsWith("/token/")) return reply({ access_token: "t", expires_in: 36000 });
  if (url.endsWith("/payments/")) {
    sent.push({
      headers: init.headers as Record<string, string>,
      body: JSON.parse(String(init.body)),
    });
    return reply({ id: "pedido-1", status: "waiting_payment", pix: { qrCode: "000201" } });
  }
  return reply(order);
}

const body = (extra: object = {}) => ({
  orderId: randomUUID(),
  name: "Maria Souza",
  email: "Cliente@Example.com",
  phone: "(99) 99999-9999",
  cpf: "529.982.247-25",
  fingerprint: "aparelho-123",
  bumps: [],
  method: "pix",
  ...extra,
});
const post = (data: object) =>
  createPayment(
    new Request("https://site.test/api/pagamentos", {
      method: "POST",
      headers: { "x-forwarded-for": randomUUID() },
      body: JSON.stringify(data),
    }),
  );
const status = (ref: string) =>
  readPayment(new Request(`https://site.test/api/pagamentos?pedido=${encodeURIComponent(ref)}`));

beforeEach(() => {
  sent.length = 0;
  order = {
    status: "waiting_payment",
    baseAmount: "29.90",
    product: { id: "189439cf-c4af-40e0-956e-2aa648c627ee" },
  };
  vi.stubGlobal("fetch", fakeFetch);
  vi.stubEnv("CAKTO_CLIENT_ID", "id");
  vi.stubEnv("CAKTO_CLIENT_SECRET", "segredo");
  vi.stubEnv("LINK_ACESSO_COMPLETO", "https://entrega.test/completo");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pagamentos Cakto", () => {
  it.each([
    ["completo", "7pfy4rt", 1999],
    ["colecao", "roh56kb", 1299],
    ["negocio", "siivnh3", 1999],
  ])("cobra o desconto do plano %s só pela oferta certa", async (plan, offerId, cents) => {
    vi.stubEnv("ENTREGA_KEY", "a".repeat(64));
    const result = await (await post(body({ plan, off: true }))).json();
    expect(sent[0]?.body).toMatchObject({ items: [{ offerId }] });
    expect(result).toMatchObject({ totalCents: cents });
    order = {
      status: "paid",
      baseAmount: (cents / 100).toFixed(2),
      product: { id: CAKTO[plan as PlanId].productId },
    };
    expect(await (await status(result.ref)).json()).toMatchObject({ status: "paid" });
  });

  it("não dá desconto no essencial nem junto com adicionais", async () => {
    vi.stubEnv("ENTREGA_KEY", "a".repeat(64));
    expect((await post(body({ plan: "essencial", off: true }))).status).toBe(400);
    expect((await post(body({ bumps: ["fe"], off: true }))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it.each([
    ["essencial", "rjj2t7e", 1090],
    ["completo", "6jpywkd", 2990],
    ["colecao", "37nro9o", 1799],
    ["negocio", "39q7nyw", 2799],
  ])("gera o Pix do plano %s com a oferta e o valor certos", async (plan, offerId, cents) => {
    vi.stubEnv("ENTREGA_KEY", "a".repeat(64));
    const result = await (await post(body({ plan }))).json();
    expect(sent[0]?.body).toMatchObject({ items: [{ offerId }] });
    expect(result).toMatchObject({ pixCode: "000201", totalCents: cents });
  });

  it("fica desligado sem o link de entrega", async () => {
    vi.stubEnv("LINK_ACESSO_COMPLETO", "");
    expect((await post(body())).status).toBe(503);
    expect(sent).toHaveLength(0);
  });

  it("cria o Pix com a oferta do servidor e não libera acesso", async () => {
    const data = body({ offerId: "outra", amount: 1 });
    const result = await (await post(data)).json();
    expect(sent[0]?.headers["x-idempotency-key"]).toBe(data.orderId);
    expect(sent[0]?.body).toMatchObject({
      paymentMethod: "pix",
      items: [{ offerId: "6jpywkd" }],
      customer: { phone: "5599999999999", docNumber: "52998224725" },
    });
    expect(result).toMatchObject({ status: "pending", pixCode: "000201", totalCents: 2990 });
    expect(result.links).toBeUndefined();
  });

  it("libera quando a Cakto confirma e retira no reembolso", async () => {
    const { ref } = await (await post(body())).json();
    order.status = "paid";
    const paid = await (await status(ref)).json();
    expect(paid.links).toEqual([expect.objectContaining({ url: "https://entrega.test/completo" })]);
    order.status = "refunded";
    expect((await (await status(ref)).json()).links).toBeUndefined();
  });

  it("não libera com valor diferente nem com referência forjada", async () => {
    const { ref } = await (await post(body())).json();
    order = { ...order, status: "paid", baseAmount: "1.00" };
    expect((await (await status(ref)).json()).status).toBe("pending");
    const forged = makeReference("errado", { id: "pedido-1", method: "pix", bumps: ["fe"] });
    expect((await status(forged)).status).toBe(404);
  });

  it("cobra o Essencial na oferta dele e entrega o link dele", async () => {
    vi.stubEnv("LINK_ACESSO_ESSENCIAL", "https://entrega.test/essencial");
    order = {
      status: "waiting_payment",
      baseAmount: "10.90",
      product: { id: "1723a70c-ec07-4154-aa0e-d406e679c094" },
    };
    const result = await (await post(body({ plan: "essencial" }))).json();
    expect(sent[0]?.body).toMatchObject({ items: [{ offerId: "rjj2t7e" }] });
    expect(result).toMatchObject({ plan: "essencial", totalCents: 1090 });
    order.status = "paid";
    const paid = await (await status(result.ref)).json();
    expect(paid.links).toEqual([
      expect.objectContaining({ url: "https://entrega.test/essencial" }),
    ]);
  });

  it("cobra a oferta pela quantidade de adicionais e entrega os links", async () => {
    vi.stubEnv("LINK_PACK_FE", "https://entrega.test/fe");
    vi.stubEnv("LINK_PACK_BEBE", "https://entrega.test/bebe");
    order.baseAmount = "49.88";
    const result = await (await post(body({ bumps: ["fe", "bebe", "fe"] }))).json();
    expect(sent[0]?.body).toMatchObject({ items: [{ offerId: "tv2dyyg" }] });
    expect(result.totalCents).toBe(4988);
    order.status = "paid";
    expect((await (await status(result.ref)).json()).links).toHaveLength(3);
  });

  it("recusa adicional sem entrega e nome vazio", async () => {
    expect((await post(body({ bumps: ["natal"] }))).status).toBe(400);
    expect((await post(body({ name: " " }))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe("venda enviada à Meta", () => {
  it("envia só o pedido pago, com o número do pedido e sem e-mail aberto", async () => {
    vi.stubEnv("META_PIXEL_ID", "123456789");
    vi.stubEnv("META_CAPI_TOKEN", "token-de-teste");
    const events: string[] = [];
    vi.stubGlobal("fetch", (input: string | URL | Request, init: RequestInit = {}) => {
      if (String(input).startsWith("https://graph.facebook.com/")) {
        events.push(String(init.body));
        return Promise.resolve(new Response("{}", { status: 200 }));
      }
      return fakeFetch(input, init);
    });
    const ref = makeReference("segredo", { id: "venda-meta", method: "pix", bumps: [] });
    await status(ref);
    expect(events).toHaveLength(0);
    order = {
      ...order,
      status: "paid",
      ...{ paidAt: new Date().toISOString(), customer: { email: "Cliente@Example.com" } },
    };
    await status(ref);
    await status(ref);
    expect(events).toHaveLength(1);
    expect(events[0]).toContain('"event_id":"venda-meta"');
    expect(events[0]).toContain('"value":29.9');
    expect(events[0]?.toLowerCase()).not.toContain("cliente@example.com");
  });
});
