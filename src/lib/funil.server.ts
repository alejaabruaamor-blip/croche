// Funil: conta quantas pessoas chegaram em cada etapa, por dia e por origem do anúncio.
// Com um banco Redis (Upstash) a contagem é permanente. Sem ele, usa o Runtime Cache da
// Vercel, que é temporário e pode zerar.
import { getCache } from "@vercel/functions";

import { checkPassword, json, since } from "./admin.server";

export const STEPS = [
  "pressel",
  "nome",
  "quiz",
  "oferta",
  "checkout",
  "pix",
  "desconto",
  "upsell",
] as const;
export type Step = (typeof STEPS)[number];
export type FunnelData = {
  rows: { step: Step; source: string; count: number }[];
  durable: boolean;
};

type Counts = Record<string, number>;
const KEEP_SECONDS = 120 * 86_400;

function redis() {
  const url = process.env["KV_REST_API_URL"] ?? process.env["UPSTASH_REDIS_REST_URL"];
  const token = process.env["KV_REST_API_TOKEN"] ?? process.env["UPSTASH_REDIS_REST_TOKEN"];
  return url && token ? { url, token } : null;
}

async function pipeline(db: { url: string; token: string }, commands: (string | number)[][]) {
  const response = await fetch(`${db.url}/pipeline`, {
    method: "POST",
    headers: { authorization: `Bearer ${db.token}` },
    body: JSON.stringify(commands),
  });
  if (!response.ok) throw new Error(`Banco do funil falhou (${response.status})`);
  return (await response.json()) as { result: unknown }[];
}

const key = (day: string) => `funil:${day}`;

// Freio simples contra números inflados de propósito. Vale por instância do servidor.
const seen = new Map<string, { count: number; until: number }>();

export async function countStep(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    step?: unknown;
    source?: unknown;
  } | null;
  const step = STEPS.find((item) => item === body?.step);
  if (!step) return json({ ok: false }, 400);
  const source =
    String(body?.source ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9_.-]/g, "")
      .slice(0, 30) || "direto";

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const now = Date.now();
  if (seen.size > 5000) seen.clear();
  const current = seen.get(ip);
  const entry = current && current.until > now ? current : { count: 0, until: now + 600_000 };
  entry.count += 1;
  seen.set(ip, entry);
  if (entry.count > 120) return json({ ok: false }, 429);

  const field = `${step}|${source}`;
  try {
    const db = redis();
    if (db) {
      await pipeline(db, [
        ["HINCRBY", key(since(1)), field, 1],
        ["EXPIRE", key(since(1)), KEEP_SECONDS],
      ]);
    } else {
      const cache = getCache();
      const counts = ((await cache.get(key(since(1)))) ?? {}) as Counts;
      await cache.set(
        key(since(1)),
        { ...counts, [field]: (counts[field] ?? 0) + 1 },
        { ttl: KEEP_SECONDS },
      );
    }
  } catch (error) {
    console.error(error);
  }
  return json({ ok: true });
}

export async function readFunnel(request: Request) {
  const denied = checkPassword(request);
  if (denied) return denied;
  const asked = Number(new URL(request.url).searchParams.get("dias"));
  const days = [1, 7, 30, 90].includes(asked) ? asked : 7;
  const names = Array.from({ length: days }, (_, i) => key(since(i + 1)));
  try {
    const db = redis();
    let list: Counts[];
    if (db) {
      const replies = await pipeline(
        db,
        names.map((name) => ["HGETALL", name]),
      );
      // O Redis devolve [campo, valor, campo, valor...].
      list = replies.map(({ result }) => {
        const flat = (result ?? []) as string[];
        const counts: Counts = {};
        for (let i = 0; i < flat.length; i += 2) counts[flat[i]!] = Number(flat[i + 1]);
        return counts;
      });
    } else {
      const cache = getCache();
      list = (await Promise.all(names.map((name) => cache.get(name)))).map(
        (value) => (value ?? {}) as Counts,
      );
    }
    const total: Counts = {};
    for (const counts of list) {
      for (const [field, value] of Object.entries(counts)) {
        total[field] = (total[field] ?? 0) + value;
      }
    }
    const rows = Object.entries(total).map(([field, count]) => {
      const [step, source] = field.split("|") as [Step, string];
      return { step, source, count };
    });
    return json({ rows, durable: Boolean(db) } satisfies FunnelData);
  } catch (error) {
    console.error(error);
    return json({ error: "Não foi possível ler o funil." }, 502);
  }
}
