import { afterEach, describe, expect, it, vi } from "vitest";

import { countStep, readFunnel } from "@/lib/funil.server";

const send = (body: unknown) =>
  countStep(
    new Request("https://site.test/api/evento", { method: "POST", body: JSON.stringify(body) }),
  );
const read = (password = "senha-correta-123") =>
  readFunnel(
    new Request("https://site.test/api/evento?dias=7", {
      headers: { "x-admin-senha": password },
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("funil", () => {
  it("soma as etapas por origem e exige senha para ler", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    await send({ step: "pressel", source: "Facebook" });
    await send({ step: "pressel", source: "facebook" });
    await send({ step: "oferta" });
    expect((await send({ step: "outra" })).status).toBe(400);
    expect((await read("errada")).status).toBe(401);
    const body = (await (await read()).json()) as { rows: unknown[]; durable: boolean };
    expect(body.durable).toBe(false);
    expect(body.rows).toEqual(
      expect.arrayContaining([
        { step: "pressel", source: "facebook", count: 2 },
        { step: "oferta", source: "direto", count: 1 },
      ]),
    );
  });

  it("usa o banco quando ele está configurado", async () => {
    vi.stubEnv("ADMIN_SENHA", "senha-correta-123");
    vi.stubEnv("KV_REST_API_URL", "https://redis.test");
    vi.stubEnv("KV_REST_API_TOKEN", "t");
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      const commands = JSON.parse(String(init.body)) as string[][];
      return Response.json(
        commands.map((_, i) => ({ result: i === 0 ? ["pix|direto", "3"] : [] })),
      );
    });
    const body = await (await read()).json();
    expect(body).toEqual({ rows: [{ step: "pix", source: "direto", count: 3 }], durable: true });
  });
});
