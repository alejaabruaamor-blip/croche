import { createDecipheriv, createHmac, timingSafeEqual } from "node:crypto";
import { gunzipSync } from "node:zlib";

import type { BumpId, PlanId } from "./catalog";

export type Item = PlanId | BumpId;

// Cada item pago: onde está o conteúdo criptografado e, se for PDF, o nome do arquivo.
const ITEMS: Record<Item, { load: () => Promise<{ default: string }>; file?: string }> = {
  essencial: { load: () => import("../entrega/essencial") },
  completo: { load: () => import("../entrega/completo") },
  colecao: { load: () => import("../entrega/colecao") },
  negocio: { load: () => import("../entrega/negocio") },
  fe: { load: () => import("../entrega/fe"), file: "pack-fe.pdf" },
  natal: { load: () => import("../entrega/natal"), file: "pack-natal.pdf" },
  bebe: { load: () => import("../entrega/bebe"), file: "pack-bebe.pdf" },
  papelaria: { load: () => import("../entrega/papelaria"), file: "kit-papelaria.pdf" },
};

const isItem = (value: string): value is Item => Object.hasOwn(ITEMS, value);

const readKey = () => {
  const hex = process.env["ENTREGA_KEY"]?.trim() ?? "";
  return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, "hex") : null;
};

const signature = (key: Buffer, item: string, orderId: string) =>
  createHmac("sha256", key).update(`acesso:${item}:${orderId}`).digest("base64url");

/** Link de acesso de um pedido pago. Null enquanto ENTREGA_KEY não existir. */
export function accessUrl(item: Item, orderId: string) {
  const key = readKey();
  if (!key) return null;
  return `/api/acesso?t=${item}.${orderId}.${signature(key, item, orderId)}`;
}

const text = (message: string, status: number) =>
  new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

export async function serveAccess(request: Request) {
  const key = readKey();
  if (!key) return text("Acesso ainda não configurado.", 503);

  const token = new URL(request.url).searchParams.get("t") ?? "";
  const [item = "", orderId = "", received = ""] = token.split(".");
  const expected = Buffer.from(signature(key, item, orderId));
  const given = Buffer.from(received);
  if (!isItem(item) || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return text("Link de acesso inválido.", 403);
  }

  const { load, file } = ITEMS[item];
  const { default: packed } = await load();
  const raw = Buffer.from(packed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  const content = gunzipSync(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]));

  // Em pedaços: a Vercel limita respostas que não são transmitidas por streaming a 4,5 MB.
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < content.length; i += 65536) {
        controller.enqueue(content.subarray(i, i + 65536));
      }
      controller.close();
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": file ? "application/pdf" : "text/html; charset=utf-8",
      ...(file ? { "Content-Disposition": `inline; filename="${file}"` } : {}),
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
