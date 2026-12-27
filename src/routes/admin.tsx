import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import type { AdminData, AdminOrder } from "@/lib/admin.server";
import type { Online, Page } from "@/lib/online.server";
import { PLANS, formatBRL } from "@/lib/catalog";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Painel — Retrato em Crochê" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPage,
});

const KEY = "admin-croche";
const PERIODS = [
  [1, "Hoje"],
  [7, "7 dias"],
  [30, "30 dias"],
  [90, "90 dias"],
] as const;
const STATUS: Record<AdminOrder["status"], string> = {
  paid: "Pago",
  pending: "Aguardando",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Reembolsado",
};
const box = "rounded-2xl border border-[#3a322b] bg-[#231e1a] p-4";

const PAGE_NAMES: [Page, string][] = [
  ["pressel", "Início e quiz"],
  ["oferta", "Oferta"],
  ["checkout", "Checkout"],
  ["upsell", "Upsell"],
];

/** Atualiza sozinho a cada 15 segundos enquanto o painel está aberto. */
function Live({ password }: { password: string }) {
  const [online, setOnline] = useState<Online>();

  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      void fetch("/api/online", { headers: { "x-admin-senha": encodeURIComponent(password) } })
        .then(async (response) => {
          const body = response.ok ? ((await response.json()) as Online) : undefined;
          if (alive) setOnline(body);
        })
        .catch(() => alive && setOnline(undefined));
    };
    load();
    const timer = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [password]);

  return (
    <section className={box}>
      <p className="flex items-center gap-2 text-sm font-bold">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#7fc495]" />
        No site agora
      </p>
      <p className="text-4xl font-black">{online ? online.total : "—"}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-4 text-sm sm:grid-cols-4">
        {PAGE_NAMES.map(([page, name]) => (
          <p key={page} className="flex justify-between gap-2">
            <span className="text-[#b3a596]">{name}</span>
            <b>{online ? online.pages[page] : "—"}</b>
          </p>
        ))}
      </div>
    </section>
  );
}

const sum = (orders: AdminOrder[]) => orders.reduce((total, order) => total + order.cents, 0);

/** Junta as vendas pagas por um rótulo (produto, origem, campanha). */
function group(orders: AdminOrder[], label: (order: AdminOrder) => string) {
  const map = new Map<string, AdminOrder[]>();
  for (const order of orders) {
    map.set(label(order), [...(map.get(label(order)) ?? []), order]);
  }
  return [...map].sort((a, b) => sum(b[1]) - sum(a[1]));
}

function Table({ title, rows }: { title: string; rows: [string, AdminOrder[]][] }) {
  return (
    <section className={box}>
      <h2 className="mb-2 font-extrabold">{title}</h2>
      {rows.length === 0 && <p className="text-sm text-[#b3a596]">Sem vendas no período.</p>}
      {rows.map(([name, list]) => (
        <div key={name} className="flex justify-between gap-3 border-t border-[#3a322b] py-2">
          <span className="min-w-0 break-words text-sm">{name}</span>
          <span className="shrink-0 text-sm font-bold">
            {list.length} · {formatBRL(sum(list))}
          </span>
        </div>
      ))}
    </section>
  );
}

function AdminPage() {
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [days, setDays] = useState(7);
  const [data, setData] = useState<AdminData>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPassword(sessionStorage.getItem(KEY) ?? "");
  }, []);

  const load = useCallback(async () => {
    if (!password) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/admin?dias=${days}`, {
        headers: { "x-admin-senha": encodeURIComponent(password) },
      });
      const body = (await response.json()) as AdminData & { error?: string };
      if (!response.ok) {
        if (response.status === 401) {
          sessionStorage.removeItem(KEY);
          setPassword("");
        }
        throw new Error(body.error ?? "Não foi possível carregar.");
      }
      sessionStorage.setItem(KEY, password);
      setData(body);
    } catch (cause) {
      setData(undefined);
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar.");
    } finally {
      setLoading(false);
    }
  }, [days, password]);

  useEffect(() => {
    void load();
  }, [load]);

  const login = (event: FormEvent) => {
    event.preventDefault();
    setPassword(typed.trim());
  };

  const orders = data?.orders ?? [];
  const paid = orders.filter((order) => order.status === "paid");
  const pending = orders.filter((order) => order.status === "pending");
  const cards = [
    ["Vendido", formatBRL(sum(paid))],
    ["Vendas pagas", String(paid.length)],
    ["Ticket médio", paid.length ? formatBRL(Math.round(sum(paid) / paid.length)) : "—"],
    ["Aguardando", `${pending.length} · ${formatBRL(sum(pending))}`],
    [
      "Conversão da cobrança",
      orders.length ? `${Math.round((paid.length / orders.length) * 100)}%` : "—",
    ],
    ["Com order bump", String(paid.filter((order) => order.bumps > 0).length)],
  ] as const;

  return (
    <main className="min-h-screen bg-[#14110f] px-4 py-6 text-[#f3ebdf] [color-scheme:dark]">
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-black">Painel de vendas</h1>
        {!password ? (
          <form onSubmit={login} className={box + " space-y-3"}>
            <label className="block text-sm font-semibold">
              Senha do painel
              <input
                type="password"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#4a4038] bg-[#14110f] px-3 py-3 text-base"
              />
            </label>
            <button className="w-full rounded-xl bg-[#386447] py-3 font-extrabold text-white">
              Entrar
            </button>
            {error && <p className="text-sm text-[#ff8a8f]">{error}</p>}
          </form>
        ) : (
          <>
            <Live password={password} />
            <div className="flex flex-wrap gap-2">
              {PERIODS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={days === value}
                  onClick={() => setDays(value)}
                  className={`rounded-full border px-4 py-2 text-sm font-bold ${days === value ? "border-[#b4472f] bg-[#b4472f] text-white" : "border-[#4a4038] bg-[#231e1a]"}`}
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => void load()}
                className="ml-auto rounded-full border border-[#7fc495] px-4 py-2 text-sm font-bold text-[#7fc495]"
              >
                {loading ? "Carregando…" : "Atualizar"}
              </button>
            </div>
            {error && <p className="text-sm text-[#ff8a8f]">{error}</p>}
            {data && (
              <>
                {!data.pixel && (
                  <p className="rounded-xl bg-[#3d3113] text-[#ffe2a0] p-3 text-sm">
                    Meta Pixel ainda não configurado: os anúncios não estão recebendo os eventos.
                  </p>
                )}
                {data.truncated && (
                  <p className="rounded-xl bg-[#3d3113] text-[#ffe2a0] p-3 text-sm">
                    Há pedidos demais neste período: os totais mostram só os mais recentes.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {cards.map(([label, value]) => (
                    <div key={label} className={box}>
                      <p className="text-xs text-[#b3a596]">{label}</p>
                      <p className="text-xl font-black">{value}</p>
                    </div>
                  ))}
                </div>
                <Table title="Por produto" rows={group(paid, (order) => PLANS[order.plan].title)} />
                <Table
                  title="Por origem do anúncio"
                  rows={group(paid, (order) =>
                    order.source
                      ? `${order.source}${order.campaign ? ` · ${order.campaign}` : ""}`
                      : "Sem UTM",
                  )}
                />
                <section className={box}>
                  <h2 className="mb-2 font-extrabold">Pedidos ({orders.length})</h2>
                  {orders.slice(0, 100).map((order) => (
                    <div key={order.id} className="border-t border-[#3a322b] py-3 text-sm">
                      <div className="flex justify-between gap-3 font-bold">
                        <span className="min-w-0 break-words">{order.name || "Sem nome"}</span>
                        <span className={order.status === "paid" ? "text-[#7fc495]" : ""}>
                          {STATUS[order.status]} · {formatBRL(order.cents)}
                        </span>
                      </div>
                      <p className="break-words text-xs text-[#b3a596]">
                        {new Date(order.createdAt).toLocaleString("pt-BR", {
                          timeZone: "America/Sao_Paulo",
                        })}{" "}
                        · {order.method} · {PLANS[order.plan].title}
                        {order.bumps ? ` + ${order.bumps} bump` : ""}
                      </p>
                      <p className="break-all text-xs">
                        {order.email}
                        {order.phone && (
                          <>
                            {" · "}
                            <a
                              className="font-bold text-[#7fc495] underline"
                              href={`https://wa.me/${order.phone.replace(/\D/g, "")}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              WhatsApp
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  ))}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
