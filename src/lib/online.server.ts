// Visitantes no site agora. Guardado no Runtime Cache da Vercel (temporário, sem banco de dados):
// a contagem é aproximada e some sozinha depois que a pessoa sai.
import { getCache } from "@vercel/functions";

import { checkPassword, json } from "./admin.server";

export const PAGES = ["pressel", "oferta", "checkout", "upsell"] as const;
export type Page = (typeof PAGES)[number];
export type Online = { total: number; pages: Record<Page, number> };

type Shard = Record<string, [seen: number, page: Page]>;

// Repartir reduz a chance de duas pessoas gravarem por cima uma da outra.
const SHARDS = 16;
// O navegador avisa a cada 45 s; sem aviso em 100 s, saiu.
const WINDOW = 100_000;
const key = (shard: number) => `online:${shard}`;

const active = (shard: unknown, now: number) =>
  Object.entries((shard ?? {}) as Shard).filter(([, [seen]]) => now - seen < WINDOW);

export async function ping(request: Request) {
  const body = (await request.json().catch(() => null)) as { id?: unknown; page?: unknown } | null;
  const id = body?.id;
  const page = PAGES.find((item) => item === body?.page);
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id) || !page) {
    return json({ ok: false }, 400);
  }
  try {
    const cache = getCache();
    const shard = parseInt(id.slice(0, 2), 16) % SHARDS;
    const now = Date.now();
    const entries = active(await cache.get(key(shard)), now).slice(-500);
    await cache.set(
      key(shard),
      { ...Object.fromEntries(entries), [id]: [now, page] },
      { ttl: 200 },
    );
  } catch (error) {
    console.error(error);
  }
  return json({ ok: true });
}

export async function readOnline(request: Request) {
  const denied = checkPassword(request);
  if (denied) return denied;
  try {
    const cache = getCache();
    const now = Date.now();
    const shards = await Promise.all(
      Array.from({ length: SHARDS }, (_, shard) => cache.get(key(shard))),
    );
    const pages: Online["pages"] = { pressel: 0, oferta: 0, checkout: 0, upsell: 0 };
    let total = 0;
    for (const shard of shards) {
      for (const [, [, page]] of active(shard, now)) {
        pages[page] += 1;
        total += 1;
      }
    }
    return json({ total, pages } satisfies Online);
  } catch (error) {
    console.error(error);
    return json({ error: "Contagem ao vivo indisponível." }, 502);
  }
}
