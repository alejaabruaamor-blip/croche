import { afterEach, describe, expect, it, vi } from "vitest";

const mails: { to: string; text: string }[] = [];
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: (mail: { to: string; text: string }) => {
        mails.push(mail);
        return Promise.resolve();
      },
    }),
  },
}));

import { packBumps, sendAccess, unpackBumps } from "../lib/email.server";

afterEach(() => vi.unstubAllEnvs());

describe("e-mail de acesso", () => {
  it("guarda e recupera os adicionais, ignorando o que não conhece", () => {
    expect(unpackBumps(packBumps(["fe", "natal"]))).toEqual(["fe", "natal"]);
    expect(unpackBumps("bumps:xx")).toEqual([]);
    expect(unpackBumps(null)).toEqual([]);
  });

  it("não envia sem a conta configurada e envia uma vez só por pedido", async () => {
    vi.stubEnv("ENTREGA_KEY", "a".repeat(64));
    const purchase = {
      orderId: "11111111-1111-4111-8111-111111111111",
      plan: "completo" as const,
      bumps: ["fe" as const],
      email: "cliente@example.com",
      name: "Maria Silva",
    };
    await sendAccess(purchase);
    expect(mails).toHaveLength(0);
    vi.stubEnv("GMAIL_USER", "loja@example.com");
    vi.stubEnv("GMAIL_APP_PASSWORD", "abcd efgh ijkl mnop");
    await sendAccess(purchase);
    await sendAccess(purchase);
    expect(mails).toHaveLength(1);
    expect(mails[0]?.to).toBe("cliente@example.com");
    expect(mails[0]?.text).toContain("/api/acesso?t=completo.");
    expect(mails[0]?.text).toContain("/api/acesso?t=fe.");
  });
});
