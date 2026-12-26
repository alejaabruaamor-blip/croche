import { createDecipheriv, createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync } from "node:zlib";

import type { PlanId } from "./catalog";

const readKey = () => {
  const hex = process.env["ENTREGA_KEY"]?.trim() ?? "";
  return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, "hex") : null;
};

const signature = (key: Buffer, plan: string, orderId: string) =>
  createHmac("sha256", key).update(`acesso:${plan}:${orderId}`).digest("base64url");

/** Link de acesso de um pedido pago. Null enquanto ENTREGA_KEY não existir. */
export function accessUrl(plan: PlanId, orderId: string) {
  const key = readKey();
  if (!key) return null;
  return `/api/acesso?t=${plan}.${orderId}.${signature(key, plan, orderId)}`;
}

const text = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function serveAccess(request: Request) {
  const key = readKey();
  if (!key) return text("Acesso ainda não configurado.", 503);

  const token = new URL(request.url).searchParams.get("t") ?? "";
  const [plan = "", orderId = "", received = ""] = token.split(".");
  const expected = Buffer.from(signature(key, plan, orderId));
  const given = Buffer.from(received);
  if (
    (plan !== "essencial" && plan !== "completo") ||
    given.length !== expected.length ||
    !timingSafeEqual(given, expected)
  ) {
    return text("Link de acesso inválido.", 403);
  }

  const { default: packed } =
    plan === "completo"
      ? await import("../entrega/completo")
      : await import("../entrega/essencial");
  const raw = Buffer.from(packed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const html = gunzipSync(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]));

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
