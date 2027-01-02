import { createFileRoute } from "@tanstack/react-router";
import {
  BarChart3,
  DollarSign,
  ExternalLink,
  Filter,
  Home,
  LogOut,
  Megaphone,
  Package,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  User,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";

import type { AdminData, AdminOrder } from "@/lib/admin.server";
import { PLANS, formatBRL, type PlanId, isUpsell } from "@/lib/catalog";
import type { Online, Page } from "@/lib/online.server";
import type { FunnelData, Step } from "@/lib/funil.server";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [{ title: "Painel — Retrato em Crochê" }, { name: "robots", content: "noindex" }],
  }),
  component: AdminPage,
});

const KEY = "admin-croche";
const PERIODS = [
  [1, "Hoje"],
  [7, "Últimos 7 dias"],
  [30, "Últimos 30 dias"],
  [90, "Últimos 90 dias"],
] as const;
const VIEWS = [
  ["geral", "Visão geral", Home],
  ["funil", "Funil", Filter],
  ["pedidos", "Pedidos", ShoppingBag],
  ["clientes", "Clientes", Users],
  ["produtos", "Produtos", Package],
  ["anuncios", "Anúncios", Megaphone],
  ["config", "Configurações", Settings],
] as const;
type View = (typeof VIEWS)[number][0];

const STATUS: Record<AdminOrder["status"], [label: string, color: string]> = {
  paid: ["Pago", "bg-emerald-100 text-emerald-700"],
  pending: ["Pendente", "bg-orange-100 text-orange-700"],
  rejected: ["Recusado", "bg-red-100 text-red-700"],
  cancelled: ["Cancelado", "bg-slate-200 text-slate-600"],
  refunded: ["Reembolsado", "bg-violet-100 text-violet-700"],
};
const PAGE_NAMES: [Page, string][] = [
  ["pressel", "Início"],
  ["oferta", "Oferta"],
  ["checkout", "Checkout"],
  ["upsell", "Upsell"],
];
const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5";
const shortName = (plan: PlanId) => PLANS[plan].title.replace(" — Retrato em Crochê", "");

const zone = "America/Sao_Paulo";
const dayOf = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(iso));
const brDay = (day: string) => day.split("-").reverse().join("/");
const sum = (orders: AdminOrder[]) => orders.reduce((total, order) => total + order.cents, 0);
const total = (orders: AdminOrder[], key: "net" | "fee") =>
  orders.reduce((value, order) => value + order[key], 0);
const percent = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}%` : "—";
const AD_KEY = "admin-croche-anuncios";
const isPaid = (order: AdminOrder) => order.status === "paid";
const customers = (orders: AdminOrder[]) => new Set(orders.map((o) => o.email || o.id)).size;

function groupBy(orders: AdminOrder[], label: (order: AdminOrder) => string) {
  const map = new Map<string, AdminOrder[]>();
  for (const order of orders) {
    map.set(label(order), [...(map.get(label(order)) ?? []), order]);
  }
  return [...map].sort((a, b) => sum(b[1].filter(isPaid)) - sum(a[1].filter(isPaid)));
}

/** Visitantes agora, atualizado a cada 15 segundos. */
function useOnline(password: string) {
  const [online, setOnline] = useState<Online>();
  useEffect(() => {
    if (!password) return;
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
  return online;
}

const STEP_NAMES: [Step, string][] = [
  ["pressel", "Abriu a primeira página"],
  ["nome", "Tocou em começar"],
  ["quiz", "Terminou o quiz"],
  ["oferta", "Viu a oferta"],
  ["checkout", "Abriu o checkout"],
  ["pix", "Gerou o pagamento"],
];

function Funnel({ password, days, paid }: { password: string; days: number; paid: number }) {
  const [data, setData] = useState<FunnelData>();
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setData(undefined);
    setError("");
    void fetch(`/api/evento?dias=${days}`, {
      headers: { "x-admin-senha": encodeURIComponent(password) },
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const body = (await response.json()) as FunnelData;
        if (alive) setData(body);
      })
      .catch(() => alive && setError("Não foi possível ler o funil."));
    return () => {
      alive = false;
    };
  }, [password, days]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Carregando…</p>;
  const count = (step: Step, source?: string) =>
    data.rows
      .filter((row) => row.step === step && (!source || row.source === source))
      .reduce((total, row) => total + row.count, 0);
  const top = Math.max(1, ...STEP_NAMES.map(([step]) => count(step)));
  const sources = [...new Set(data.rows.map((row) => row.source))];
  const lines: [string, number, number | null][] = STEP_NAMES.map(([step, name], i) => [
    name,
    count(step),
    i ? count(STEP_NAMES[i - 1]![0]) : null,
  ]);
  lines.push(["Pagou (confirmado na Cakto)", paid, count("pix")]);

  return (
    <>
      {!data.durable && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm">
          Contagem temporária: pode zerar. Para guardar o histórico, ligue o banco Upstash Redis na
          Vercel.
        </p>
      )}
      <section className={card + " space-y-3"}>
        {lines.map(([name, value, before]) => (
          <div key={name}>
            <div className="flex justify-between gap-3 text-sm">
              <span className="font-semibold">{name}</span>
              <span>
                <b>{value}</b>
                {before ? (
                  <span className="text-slate-500">
                    {" "}
                    · {Math.round((value / before) * 100)}% da anterior
                  </span>
                ) : null}
              </span>
            </div>
            <div className="mt-1 h-3 rounded-full bg-slate-100">
              <div
                className="h-3 rounded-full bg-blue-600"
                style={{ width: `${Math.min(100, (value / Math.max(top, paid)) * 100)}%` }}
              />
            </div>
          </div>
        ))}
        <p className="text-sm text-slate-500">
          Viram desconto ao voltar: {count("desconto")} · Viram upsell: {count("upsell")}
        </p>
      </section>
      <section className={card}>
        <h2 className="mb-3 font-bold">Por origem do anúncio</h2>
        <Table
          head={["Origem", "Entraram", "Oferta", "Checkout", "Pagamento gerado"]}
          rows={sources.map((source) => [
            source,
            [
              source,
              count("pressel", source),
              count("oferta", source),
              count("checkout", source),
              count("pix", source),
            ],
          ])}
        />
      </section>
    </>
  );
}

function Stat(props: {
  icon: typeof Home;
  color: string;
  label: string;
  value: string;
  children: ReactNode;
}) {
  const Icon = props.icon;
  return (
    <div className={card + " flex flex-col gap-3 sm:flex-row sm:items-start"}>
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${props.color}`}>
        <Icon size={24} />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-600">{props.label}</p>
        <p className="text-2xl font-extrabold break-words">{props.value}</p>
        <div className="text-xs">{props.children}</div>
      </div>
    </div>
  );
}

/** Variação contra o período anterior do mesmo tamanho. */
function Change({ now, before }: { now: number; before: number }) {
  if (!before) return <p className="text-slate-400">sem base anterior</p>;
  const percent = Math.round(((now - before) / before) * 100);
  return (
    <p
      className={percent > 0 ? "text-emerald-600" : percent < 0 ? "text-red-600" : "text-slate-500"}
    >
      {percent < 0 ? "↓ " : "↑ +"}
      {percent}%
    </p>
  );
}

function Chart({ orders, days }: { orders: AdminOrder[]; days: string[] }) {
  const series = [
    ["Vendas pagas", "#2563eb", isPaid],
    ["Não pagas", "#93c5fd", (o: AdminOrder) => !isPaid(o)],
  ] as const;
  const values = series.map(([, , match]) =>
    days.map((day) => orders.filter((o) => match(o) && dayOf(o.createdAt) === day).length),
  );
  const top = Math.ceil(Math.max(4, ...values.flat()) / 4) * 4;
  const x = (i: number) => 34 + (i * 550) / Math.max(1, days.length - 1);
  const y = (value: number) => 180 - (value / top) * 168;
  const step = Math.ceil(days.length / 7);

  return (
    <section className={card}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          <BarChart3 size={20} className="text-blue-600" /> Vendas por dia
        </h2>
        <div className="flex gap-4 text-xs">
          {series.map(([name, color]) => (
            <span key={name} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>
      </div>
      <svg viewBox="0 0 600 204" className="w-full" role="img" aria-label="Vendas por dia">
        {[0, 1, 2, 3, 4].map((line) => (
          <g key={line}>
            <line
              x1="30"
              x2="590"
              y1={y((top / 4) * line)}
              y2={y((top / 4) * line)}
              stroke="#e2e8f0"
            />
            <text
              x="22"
              y={y((top / 4) * line) + 4}
              textAnchor="end"
              className="text-[20px] sm:text-[11px]"
              fill="#64748b"
            >
              {(top / 4) * line}
            </text>
          </g>
        ))}
        <path
          d={`M${x(0)},180 ${values[0]!.map((v, i) => `L${x(i)},${y(v)}`).join(" ")} L${x(days.length - 1)},180 Z`}
          fill="#2563eb"
          opacity="0.08"
        />
        {values.map((list, s) => (
          <g key={s} fill={series[s]![1]}>
            <polyline
              points={list.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={series[s]![1]}
              strokeWidth="2.5"
            />
            {days.length <= 31 &&
              list.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r="4">
                  <title>{`${brDay(days[i]!)}: ${v} ${series[s]![0].toLowerCase()}`}</title>
                </circle>
              ))}
          </g>
        ))}
        {days.map(
          (day, i) =>
            (days.length - 1 - i) % step === 0 && (
              <text
                key={day}
                x={x(i)}
                y="200"
                textAnchor="middle"
                className="text-[20px] sm:text-[11px]"
                fill="#475569"
              >
                {brDay(day).slice(0, 5)}
              </text>
            ),
        )}
      </svg>
    </section>
  );
}

/** O gasto com anúncios não vem da Cakto: você digita e ele fica salvo neste aparelho. */
function Profit({ period, gross, net }: { period: string; gross: number; net: number }) {
  const key = `${AD_KEY}:${period}`;
  const [typed, setTyped] = useState("");
  useEffect(() => {
    try {
      setTyped(localStorage.getItem(key) ?? "");
    } catch {
      setTyped("");
    }
  }, [key]);
  const text = typed.includes(",") ? typed.replace(/\./g, "").replace(",", ".") : typed;
  const spent = Math.max(0, Math.round(Number(text) * 100) || 0);
  return (
    <section className={card + " space-y-3"}>
      <h2 className="font-bold">Lucro depois dos anúncios</h2>
      <label className="block text-sm font-semibold">
        Quanto você gastou em anúncios neste período (R$)
        <input
          inputMode="decimal"
          value={typed}
          placeholder="0,00"
          onChange={(event) => {
            setTyped(event.target.value);
            try {
              localStorage.setItem(key, event.target.value);
            } catch {
              // armazenamento bloqueado: vale só enquanto a página está aberta
            }
          }}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:max-w-xs"
        />
      </label>
      {spent > 0 ? (
        <Lines
          lines={[
            ["Lucro (líquido − anúncios)", formatBRL(net - spent)],
            ["Retorno sobre o anúncio (bruto ÷ gasto)", `${(gross / spent).toFixed(2)}x`],
          ]}
        />
      ) : (
        <p className="text-sm text-slate-500">Digite o gasto para ver o lucro.</p>
      )}
    </section>
  );
}

function Lines({ lines }: { lines: [string, string][] }) {
  return (
    <dl className="divide-y divide-slate-100 text-sm">
      {lines.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-3 py-2">
          <dt className="text-slate-600">{name}</dt>
          <dd className="text-right font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Table({ head, rows }: { head: string[]; rows: [string, ReactNode[]][] }) {
  if (!rows.length) return <p className="text-sm text-slate-500">Nada para mostrar no período.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm whitespace-nowrap">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            {head.map((name) => (
              <th key={name} className="px-3 py-2 font-semibold">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([id, cells]) => (
            <tr key={id} className="border-t border-slate-100">
              {cells.map((cell, i) => (
                <td key={i} className="px-3 py-3">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Contact({ order }: { order: AdminOrder }) {
  return order.phone ? (
    <a
      className="font-semibold text-blue-600"
      href={`https://wa.me/${order.phone.replace(/\D/g, "")}`}
      target="_blank"
      rel="noreferrer"
    >
      WhatsApp
    </a>
  ) : (
    <span className="text-slate-400">—</span>
  );
}

function Orders({ orders }: { orders: AdminOrder[] }) {
  return (
    <Table
      head={["Cliente", "Produto", "Data", "Horário", "Valor", "Líquido", "Status", "Contato"]}
      rows={orders.map((order) => {
        const date = new Date(order.createdAt);
        const [label, color] = STATUS[order.status];
        return [
          order.id,
          [
            <span key="c">
              <span className="block font-semibold">{order.name || "Sem nome"}</span>
              <span className="text-xs text-slate-500">{order.email}</span>
            </span>,
            `${shortName(order.plan)}${order.bumps ? ` + ${order.bumps} bump` : ""}`,
            date.toLocaleDateString("pt-BR", { timeZone: zone }),
            date.toLocaleTimeString("pt-BR", {
              timeZone: zone,
              hour: "2-digit",
              minute: "2-digit",
            }),
            `${formatBRL(order.cents)} · ${order.method}`,
            isPaid(order) ? (
              <span key="n">
                <span className="block font-semibold">{formatBRL(order.net)}</span>
                <span className="text-xs text-slate-500">taxa {formatBRL(order.fee)}</span>
              </span>
            ) : (
              "—"
            ),
            <span key="s" className={`rounded-full px-3 py-1 text-xs font-semibold ${color}`}>
              {order.dispute ? "Reembolso pedido" : label}
            </span>,
            <Contact key="w" order={order} />,
          ],
        ];
      })}
    />
  );
}

function Login({ onEnter, error }: { onEnter: (password: string) => void; error: string }) {
  const [typed, setTyped] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onEnter(typed.trim());
  };
  return (
    <main className="grid min-h-screen place-items-center bg-[#0b1730] px-4">
      <form onSubmit={submit} className={card + " w-full max-w-sm space-y-3 text-slate-900"}>
        <h1 className="text-xl font-extrabold">
          Retrato<span className="text-blue-600">Crochê</span>
        </h1>
        <label className="block text-sm font-semibold">
          Senha do painel
          <input
            type="password"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-3 text-base"
          />
        </label>
        <button className="w-full rounded-xl bg-blue-600 py-3 font-bold text-white">Entrar</button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </main>
  );
}

function AdminPage() {
  const [password, setPassword] = useState("");
  const [days, setDays] = useState(7);
  const [view, setView] = useState<View>("geral");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<AdminData>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const online = useOnline(password);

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

  const logout = () => {
    sessionStorage.removeItem(KEY);
    setPassword("");
    setData(undefined);
  };

  if (!password) return <Login onEnter={setPassword} error={error} />;

  const all = data?.orders ?? [];
  // Dias do período escolhido e do anterior, para comparar.
  const dayList: string[] = [];
  if (data) {
    for (let time = Date.parse(`${data.today}T12:00:00Z`), i = 0; i < Math.max(days, 7); i += 1) {
      dayList.unshift(new Date(time - i * 86_400_000).toISOString().slice(0, 10));
    }
  }
  const from = data?.from ?? "";
  const previousFrom = from
    ? new Date(Date.parse(`${from}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10)
    : "";
  const current = all.filter((o) => dayOf(o.createdAt) >= from);
  const previous = all.filter((o) => {
    const day = dayOf(o.createdAt);
    return day >= previousFrom && day < from;
  });
  const paid = current.filter(isPaid);
  const paidBefore = previous.filter(isPaid);
  const paidToday = current.filter((o) => isPaid(o) && dayOf(o.createdAt) === data?.today);
  const pending = current.filter((o) => o.status === "pending");
  const front = paid.filter((o) => !isUpsell(o.plan));
  const withStatus = (status: AdminOrder["status"]) => current.filter((o) => o.status === status);
  const toRelease = paid.filter((o) => Date.parse(o.releaseAt) > Date.now());

  const term = search.trim().toLowerCase();
  const found = term
    ? current.filter((o) => `${o.name} ${o.email} ${o.phone}`.toLowerCase().includes(term))
    : current;
  // Buscar sempre mostra a lista de pedidos.
  const shown: View = term && view === "geral" ? "pedidos" : view;
  const title = VIEWS.find(([id]) => id === shown)![1];

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 [color-scheme:light] md:flex">
      <aside className="bg-[#0b1730] text-white md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:p-4">
        <p className="px-4 pt-4 text-xl font-extrabold md:px-2 md:pt-2 md:pb-6">
          Retrato<span className="text-blue-400">Crochê</span>
        </p>
        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-col md:p-0">
          {VIEWS.map(([id, name, Icon]) => (
            <button
              key={id}
              type="button"
              aria-current={shown === id}
              onClick={() => {
                setView(id);
                setSearch("");
              }}
              className={`flex shrink-0 items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${shown === id ? "bg-blue-600" : "text-slate-300 hover:bg-white/10"}`}
            >
              <Icon size={18} /> {name}
            </button>
          ))}
        </nav>
        <a
          href="/"
          target="_blank"
          rel="noreferrer"
          className="mt-auto hidden items-center justify-center gap-2 rounded-xl border border-white/15 py-3 text-sm font-semibold md:flex"
        >
          <ExternalLink size={16} /> Ver o site
        </a>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 md:max-w-xl">
            <Search size={18} className="shrink-0 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nome, telefone ou e-mail…"
              aria-label="Buscar cliente"
              className="w-full min-w-0 bg-transparent text-base outline-none sm:text-sm"
            />
          </label>
          <span className="ml-auto hidden items-center gap-2 text-sm font-semibold sm:flex">
            <User size={18} /> Administrador
          </span>
          <button
            type="button"
            onClick={logout}
            className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-slate-600 sm:ml-2"
          >
            <LogOut size={18} /> Sair
          </button>
        </header>

        <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold">
                {shown === "geral" ? "Painel administrativo" : title}
              </h1>
              <p className="text-sm text-slate-500">Acompanhe as vendas do seu negócio.</p>
            </div>
            <div className="flex gap-2">
              <select
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
                aria-label="Período"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
              >
                {PERIODS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void load()}
                aria-label="Atualizar"
                className="rounded-xl border border-slate-200 bg-white px-3"
              >
                <RefreshCw size={18} className={loading ? "animate-spin" : ""} />
              </button>
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {!data && !error && <p className="text-sm text-slate-500">Carregando…</p>}
          {data?.truncated && (
            <p className="rounded-xl bg-amber-100 p-3 text-sm">
              Há pedidos demais neste período: os totais mostram só os mais recentes.
            </p>
          )}

          {data && shown === "geral" && (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Stat
                  icon={DollarSign}
                  color="bg-blue-100 text-blue-600"
                  label="Faturamento bruto"
                  value={formatBRL(sum(paid))}
                >
                  <Change now={sum(paid)} before={sum(paidBefore)} />
                </Stat>
                <Stat
                  icon={DollarSign}
                  color="bg-red-100 text-red-600"
                  label="Taxas da Cakto"
                  value={formatBRL(total(paid, "fee"))}
                >
                  <p className="text-slate-500">
                    {percent(total(paid, "fee"), sum(paid))} do bruto
                  </p>
                </Stat>
                <Stat
                  icon={DollarSign}
                  color="bg-emerald-100 text-emerald-600"
                  label="Líquido (seu)"
                  value={formatBRL(total(paid, "net"))}
                >
                  <Change now={total(paid, "net")} before={total(paidBefore, "net")} />
                </Stat>
                <Stat
                  icon={ShoppingBag}
                  color="bg-violet-100 text-violet-600"
                  label="Vendas pagas"
                  value={String(paid.length)}
                >
                  <p className="text-slate-500">
                    {customers(paid)} clientes · ticket{" "}
                    {paid.length ? formatBRL(Math.round(sum(paid) / paid.length)) : "—"}
                  </p>
                </Stat>
                <Stat
                  icon={ShoppingBag}
                  color="bg-emerald-100 text-emerald-600"
                  label="Líquido hoje"
                  value={formatBRL(total(paidToday, "net"))}
                >
                  <p className="text-slate-500">
                    {paidToday.length} vendas · bruto {formatBRL(sum(paidToday))}
                  </p>
                </Stat>
                <Stat
                  icon={ShoppingBag}
                  color="bg-orange-100 text-orange-600"
                  label="Aguardando pagamento"
                  value={String(pending.length)}
                >
                  <p className="text-slate-500">{formatBRL(sum(pending))}</p>
                </Stat>
                <Stat
                  icon={User}
                  color="bg-orange-100 text-orange-600"
                  label="No site agora"
                  value={online ? String(online.total) : "—"}
                >
                  <p className="text-slate-500">
                    {online
                      ? PAGE_NAMES.map(([page, name]) => `${name} ${online.pages[page]}`).join(
                          " · ",
                        )
                      : "indisponível"}
                  </p>
                </Stat>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                <section className={card}>
                  <h2 className="mb-2 font-bold">Vendas no período</h2>
                  <Lines
                    lines={[
                      [
                        "Pix (líquido)",
                        `${paid.filter((o) => o.method === "Pix").length} · ${formatBRL(
                          total(
                            paid.filter((o) => o.method === "Pix"),
                            "net",
                          ),
                        )}`,
                      ],
                      [
                        "Cartão (líquido)",
                        `${paid.filter((o) => o.method !== "Pix").length} · ${formatBRL(
                          total(
                            paid.filter((o) => o.method !== "Pix"),
                            "net",
                          ),
                        )}`,
                      ],
                      ["Vendas da oferta principal", String(front.length)],
                      [
                        "Com order bump",
                        `${front.filter((o) => o.bumps > 0).length} (${percent(front.filter((o) => o.bumps > 0).length, front.length)})`,
                      ],
                      [
                        "Upsell 1 (treinamento)",
                        `${paid.filter((o) => o.plan === "negocio").length} (${percent(paid.filter((o) => o.plan === "negocio").length, front.length)})`,
                      ],
                      [
                        "Upsell 2 (300 gráficos)",
                        `${paid.filter((o) => o.plan === "colecao").length} (${percent(paid.filter((o) => o.plan === "colecao").length, front.length)})`,
                      ],
                      [
                        "Pedidos que viraram venda",
                        `${paid.length} de ${current.length} (${percent(paid.length, current.length)})`,
                      ],
                      ["Recusados", String(withStatus("rejected").length)],
                      ["Expirados ou cancelados", String(withStatus("cancelled").length)],
                      [
                        "Reembolsados",
                        `${withStatus("refunded").length} · ${formatBRL(sum(withStatus("refunded")))}`,
                      ],
                      [
                        "Reembolso pedido, em análise",
                        String(paid.filter((o) => o.dispute).length),
                      ],
                    ]}
                  />
                </section>
                <section className={card}>
                  <h2 className="mb-2 font-bold">Seu dinheiro</h2>
                  {data.balance ? (
                    <Lines
                      lines={[
                        ["Disponível para saque", formatBRL(data.balance.available)],
                        ["A liberar", formatBRL(data.balance.pending)],
                        ["Reserva de segurança", formatBRL(data.balance.reserved)],
                      ]}
                    />
                  ) : (
                    <p className="text-sm text-slate-500">
                      Saldo indisponível agora. Confira no painel da Cakto.
                    </p>
                  )}
                  <p className="mt-2 text-xs text-slate-500">
                    O saldo é da conta Cakto inteira. Das vendas deste site no período,{" "}
                    {formatBRL(total(toRelease, "net"))} ainda não chegaram na data de liberação.
                  </p>
                </section>
              </div>
              <Profit
                period={`${data.from}:${data.today}`}
                gross={sum(paid)}
                net={total(paid, "net")}
              />
              <Chart orders={all} days={dayList} />
              <section className={card}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-bold">
                    <ShoppingBag size={20} className="text-blue-600" /> Últimos pedidos
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView("pedidos")}
                    className="text-sm font-semibold text-blue-600"
                  >
                    Ver todos →
                  </button>
                </div>
                <Orders orders={current.slice(0, 5)} />
              </section>
            </>
          )}

          {data && shown === "funil" && (
            <Funnel
              password={password}
              days={days}
              paid={paid.filter((o) => !isUpsell(o.plan)).length}
            />
          )}

          {data && shown === "pedidos" && (
            <section className={card}>
              <p className="mb-3 text-sm text-slate-500">
                {found.length} pedidos · {pending.length} pendentes ({formatBRL(sum(pending))})
              </p>
              <Orders orders={found.slice(0, 200)} />
            </section>
          )}

          {data && shown === "clientes" && (
            <section className={card}>
              <Table
                head={["Cliente", "E-mail", "Compras pagas", "Total pago", "Contato"]}
                rows={groupBy(found, (o) => o.email || o.id).map(([id, list]) => [
                  id,
                  [
                    list[0]!.name || "Sem nome",
                    list[0]!.email,
                    list.filter(isPaid).length,
                    formatBRL(sum(list.filter(isPaid))),
                    <Contact key="w" order={list[0]!} />,
                  ],
                ])}
              />
            </section>
          )}

          {data && shown === "produtos" && (
            <section className={card}>
              <Table
                head={["Produto", "Preço", "Vendas", "Bruto", "Taxa", "Líquido"]}
                rows={(Object.keys(PLANS) as PlanId[]).map((plan) => {
                  const sales = paid.filter((o) => o.plan === plan);
                  return [
                    plan,
                    [
                      shortName(plan),
                      formatBRL(PLANS[plan].cents),
                      sales.length,
                      formatBRL(sum(sales)),
                      formatBRL(total(sales, "fee")),
                      formatBRL(total(sales, "net")),
                    ],
                  ];
                })}
              />
              <p className="mt-3 text-sm text-slate-500">
                Os valores incluem os order bumps comprados junto.{" "}
                {paid.filter((o) => o.bumps > 0).length} vendas tiveram bump.
              </p>
            </section>
          )}

          {data && shown === "anuncios" && (
            <section className={card}>
              <Table
                head={["Origem · campanha", "Pedidos", "Vendas pagas", "Bruto", "Líquido"]}
                rows={groupBy(current, (o) =>
                  o.source ? `${o.source}${o.campaign ? ` · ${o.campaign}` : ""}` : "Sem UTM",
                ).map(([name, list]) => [
                  name,
                  [
                    name,
                    list.length,
                    list.filter(isPaid).length,
                    formatBRL(sum(list.filter(isPaid))),
                    formatBRL(total(list.filter(isPaid), "net")),
                  ],
                ])}
              />
              <p className="mt-3 text-sm break-words text-slate-500">
                Use nos anúncios um link como
                <br />
                croche-ten.vercel.app/?utm_source=facebook&utm_campaign=nome
              </p>
            </section>
          )}

          {data && shown === "config" && (
            <section className={card + " space-y-3 text-sm"}>
              <p>
                <b>Meta Pixel:</b>{" "}
                {data.pixel
                  ? "ligado."
                  : "não configurado. Os anúncios não estão recebendo os eventos."}
              </p>
              <p>
                <b>Senha do painel:</b> fica na variável ADMIN_SENHA, na Vercel.
              </p>
              <p>
                <b>Pagamentos:</b> os pedidos são lidos direto da sua conta Cakto.
              </p>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
