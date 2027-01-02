import { afterEach, describe, expect, it, vi } from "vitest";

import { readAdmin, since } from "@/lib/admin.server";

const call = (password?: string, ip = "1.1.1.1") =>
  readAdmin(
    new Request("https://site.test/api/admin?dias=7", {
      headers: {
        "x-forwarded-for": ip,
        ...(password ? { "x-admin-senha": encodeURIComponent(password) } : {}),
      },
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("painel", () => {
  it("fica fechado sem senha configurada", async () => {
    vi.stubEnv("ADMIN_SENHA", "");
    expect((await call("qualquer-coisa")).status).toBe(503);
  });

  it("recusa senha errada e trava depois de várias tentativas", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    for (let i = 0; i < 8; i += 1) expect((await call("errada", "9.9.9.9")).status).toBe(401);
    expect((await call("senha-correta-123", "9.9.9.9")).status).toBe(429);
  });

  it("lista só os pedidos dos produtos do site", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    vi.stubEnv("CAKTO_CLIENT_ID", "id");
    vi.stubEnv("CAKTO_CLIENT_SECRET", "segredo");
    vi.stubEnv("LINK_ACESSO_COMPLETO", "https://entrega.test");
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      if (url.endsWith("/balance/")) {
        return Response.json({ available: "10.00", pending: "5.50", reserved: "0.00" });
      }
      if (url.includes("/token/")) {
        return Response.json({ access_token: "t", expires_in: 3600 });
      }
      const completo = url.includes("189439cf");
      return Response.json({
        next: null,
        results: completo
          ? [
              {
                id: "p1",
                status: "paid",
                baseAmount: "39.89",
                fees: "2.49",
                commissions: [{ type: "producer", commissionValue: 37.4 }],
                paymentMethod: "pix",
                createdAt: "2026-12-27T10:00:00Z",
                customer: { name: "Ana", email: "a@b.com", phone: "5511999999999" },
                utm_source: "facebook",
              },
            ]
          : [],
      });
    });
    const response = await call("senha-correta-123", "2.2.2.2");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as { orders: Record<string, unknown>[] };
    expect(body.orders).toHaveLength(1);
    expect(body.orders[0]).toMatchObject({
      cents: 3989,
      fee: 249,
      net: 3740,
      bumps: 1,
      source: "facebook",
    });
    expect(body).toMatchObject({ balance: { available: 1000, pending: 550, reserved: 0 } });
    expect(
      urls.filter((url) => url.includes("/orders/")).every((u) => u.includes("product=")),
    ).toBe(true);
  });

  it("calcula o começo do período no horário de Brasília", () => {
    expect(since(1, new Date("2026-12-27T01:00:00Z"))).toBe("2026-12-26");
    expect(since(7, new Date("2026-12-27T15:00:00Z"))).toBe("2026-12-21");
  });
});
