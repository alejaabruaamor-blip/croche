import { afterEach, describe, expect, it, vi } from "vitest";

import { ping, readOnline } from "@/lib/online.server";

const send = (body: unknown) =>
  ping(new Request("https://site.test/api/online", { method: "POST", body: JSON.stringify(body) }));
const read = (password = "senha-correta-123") =>
  readOnline(
    new Request("https://site.test/api/online", { headers: { "x-admin-senha": password } }),
  );

afterEach(() => vi.unstubAllEnvs());

describe("visitantes ao vivo", () => {
  it("conta cada visitante uma vez, na página mais recente", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    const a = "0a111111-1111-4111-8111-111111111111";
    await send({ id: a, page: "oferta" });
    await send({ id: a, page: "checkout" });
    await send({ id: "0b222222-2222-4222-8222-222222222222", page: "pressel" });
    const body = await (await read()).json();
    expect(body).toEqual({
      total: 2,
      pages: { pressel: 1, oferta: 0, checkout: 1, upsell: 0 },
    });
  });

  it("recusa aviso inválido e leitura sem a senha", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    expect((await send({ id: "x", page: "oferta" })).status).toBe(400);
    expect((await read("errada")).status).toBe(401);
  });
});
