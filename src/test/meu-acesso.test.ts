// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { findAccess } from "@/lib/meu-acesso.server";

let orders: object[] = [];
const completo = "189439cf-c4af-40e0-956e-2aa648c627ee";

const paid = (extra: object = {}) => ({
  id: randomUUID(),
  status: "paid",
  baseAmount: "29.90",
  createdAt: "2027-01-03T10:00:00-03:00",
  sck: null,
  product: { id: completo },
  customer: { email: "cliente@example.com", docNumber: "52998224725" },
  ...extra,
});

const ask = async (data: object = {}) => {
  const response = await findAccess(
    new Request("https://site.test/api/meu-acesso", {
      method: "POST",
      headers: { "x-forwarded-for": randomUUID() },
      body: JSON.stringify({ email: "Cliente@Example.com", cpf: "529.982.247-25", ...data }),
    }),
  );
  const body = (await response.json()) as { links?: { url: string }[] };
  const items = body.links?.map((link) => link.url.split("t=")[1]?.split(".")[0]);
  return { status: response.status, items };
};

beforeEach(() => {
  orders = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request) =>
    Response.json(
      String(input).endsWith("/token/")
        ? { access_token: "t", expires_in: 36000 }
        : { results: orders },
    ),
  );
  vi.stubEnv("CAKTO_CLIENT_ID", "id");
  vi.stubEnv("CAKTO_CLIENT_SECRET", "segredo");
  vi.stubEnv("LINK_ACESSO_COMPLETO", "https://entrega.test/completo");
  vi.stubEnv("ENTREGA_KEY", "a".repeat(64));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("área de acesso", () => {
  it("mostra o plano e só os adicionais comprados", async () => {
    orders = [paid({ baseAmount: "49.88", sck: "bumps:bebe,fe" })];
    expect(await ask()).toEqual({ status: 200, items: ["completo", "fe", "bebe"] });
  });

  it("não libera com CPF ou e-mail diferente, nem pedido estornado", async () => {
    orders = [paid()];
    expect((await ask({ cpf: "111.444.777-35" })).status).toBe(404);
    expect((await ask({ email: "outra@example.com" })).status).toBe(404);
    orders = [paid({ status: "refunded" })];
    expect((await ask()).status).toBe(404);
  });

  it("libera todos os adicionais só em pedido antigo que pagou algum", async () => {
    orders = [paid({ baseAmount: "39.89", createdAt: "2027-01-01T09:33:00-03:00" })];
    expect((await ask()).items).toHaveLength(5);
    orders = [paid({ baseAmount: "39.89" })];
    expect((await ask()).items).toEqual(["completo"]);
  });
});
