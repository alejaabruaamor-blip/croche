import { afterEach, describe, expect, it } from "vitest";

import { accessUrl, serveAccess } from "@/lib/entrega.server";

const ask = (path: string) => serveAccess(new Request(`http://localhost${path}`));

describe("entrega", () => {
  afterEach(() => {
    delete process.env["ENTREGA_KEY"];
  });

  it("sem chave não gera link", () => {
    expect(accessUrl("completo", "a")).toBeNull();
  });

  it("recusa link adulterado, inclusive troca de plano", async () => {
    process.env["ENTREGA_KEY"] = "ab".repeat(32);
    const url = accessUrl("essencial", "pedido-1")!;
    expect((await ask(url.replace("t=essencial", "t=completo"))).status).toBe(403);
    expect((await ask(url + "x")).status).toBe(403);
    expect((await ask("/api/acesso")).status).toBe(403);
  });

  it.each(["essencial", "completo", "fe", "natal", "bebe", "papelaria"] as const)(
    "gera link para %s",
    (item) => {
      process.env["ENTREGA_KEY"] = "ab".repeat(32);
      expect(accessUrl(item, "pedido-1")).toContain(`t=${item}.pedido-1.`);
    },
  );
});
