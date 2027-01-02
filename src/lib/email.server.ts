// E-mail com o acesso, enviado pelo Gmail do vendedor quando a Cakto avisa que o pagamento caiu.
import { getCache } from "@vercel/functions";
import nodemailer from "nodemailer";

import { ORDER_BUMPS, PLANS, type BumpId, type PlanId } from "./catalog";
import { accessUrl, type Item } from "./entrega.server";

const SITE = "https://croche-ten.vercel.app";
const WEEK_SECONDS = 7 * 24 * 60 * 60;
const sent = new Set<string>();

const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** A Cakto não guarda os adicionais: eles vão no campo `sck` da cobrança. */
export const packBumps = (bumps: readonly string[]) => `bumps:${bumps.join(",")}`;
export function unpackBumps(sck: string | null | undefined): BumpId[] {
  const ids = sck?.startsWith("bumps:") ? sck.slice(6).split(",") : [];
  return ORDER_BUMPS.filter((bump) => ids.includes(bump.id)).map((bump) => bump.id);
}

export type Purchase = {
  orderId: string;
  plan: PlanId;
  bumps: BumpId[];
  email?: string | undefined;
  name?: string | undefined;
};

/** Sem GMAIL_USER e GMAIL_APP_PASSWORD o envio fica desligado. Falha de envio lança erro. */
export async function sendAccess(purchase: Purchase) {
  const user = process.env["GMAIL_USER"]?.trim();
  const pass = process.env["GMAIL_APP_PASSWORD"]?.replace(/\s/g, "");
  if (!user || !pass || !purchase.email) return;

  const key = `email-acesso:${purchase.orderId}`;
  if (sent.has(key) || (await getCache().get(key))) return;

  const items: [Item, string][] = [
    [purchase.plan, PLANS[purchase.plan].title],
    ...ORDER_BUMPS.filter((bump) => purchase.bumps.includes(bump.id)).map(
      (bump): [Item, string] => [bump.id, bump.title],
    ),
  ];
  const links = items.flatMap(([item, title]) => {
    const path = accessUrl(item, purchase.orderId);
    return path ? [{ title, url: `${SITE}${path}` }] : [];
  });
  if (!links.length) throw new Error("Nenhum link de acesso para enviar");

  const hello = `Olá${purchase.name ? `, ${purchase.name.trim().split(/\s+/)[0]}` : ""}!`;
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
    connectionTimeout: 8000,
    socketTimeout: 8000,
  });
  await transport.sendMail({
    from: { name: "Retrato em Crochê", address: user },
    to: purchase.email,
    subject: "Seu acesso ao Retrato em Crochê",
    text: `${hello}\n\nSeu pagamento foi aprovado. Seus acessos:\n\n${links
      .map((link) => `${link.title}\n${link.url}`)
      .join("\n\n")}\n\nGuarde este e-mail. Em caso de dúvida, é só responder.`,
    html: `<div style="font:16px/1.5 Arial,sans-serif;color:#222;max-width:520px">
<p>${escape(hello)}</p><p>Seu pagamento foi aprovado. Toque para abrir:</p>
${links
  .map(
    (link) =>
      `<p><a href="${link.url}" style="display:block;background:#1f7a46;color:#fff;padding:14px;border-radius:10px;text-align:center;font-weight:bold;text-decoration:none">${escape(link.title)}</a></p>`,
  )
  .join("")}
<p>Guarde este e-mail. Em caso de dúvida, é só responder.</p></div>`,
  });
  sent.add(key);
  await getCache().set(key, 1, { ttl: WEEK_SECONDS });
}
