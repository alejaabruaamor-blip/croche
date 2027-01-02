import { createFileRoute } from "@tanstack/react-router";
import { CreditCard, Diamond } from "lucide-react";
import { useEffect, useState } from "react";

import { CardForm, OrderPanel, inputClass } from "@/components/checkout-payment";
import { usePayment } from "@/hooks/use-payment";
import {
  ORDER_BUMPS,
  NAME_KEY,
  PLANS,
  formatBRL,
  isValidCpf,
  isValidEmail,
  isValidName,
  isValidPhone,
  totalCents,
  type BumpId,
  type PlanId,
  isUpsell,
  offCents,
} from "@/lib/catalog";
import { track } from "@/lib/tracking";
import { useBackRedirect } from "@/lib/back-redirect";
import { clock, useDiscountDeadline } from "@/lib/desconto";

export const Route = createFileRoute("/checkout")({
  validateSearch: (search: Record<string, unknown>): { plano?: PlanId; oferta?: "volta" } => {
    const plano = search["plano"];
    return {
      ...(plano === "essencial" || plano === "colecao" || plano === "negocio" ? { plano } : {}),
      ...(search["oferta"] === "volta" ? { oferta: "volta" as const } : {}),
    };
  },
  head: () => ({ meta: [{ title: "Finalizar pedido — Retrato em Crochê" }] }),
  component: CheckoutPage,
});

const BUYER_KEY = "comprador-croche";

function CheckoutPage() {
  const search = Route.useSearch();
  const plan: PlanId = search.plano ?? "completo";
  const wantsOff = search.oferta === "volta" && offCents(plan) !== null;
  const offLeft = useDiscountDeadline(plan, wantsOff);
  const off = wantsOff && offLeft !== 0;
  const price = totalCents([], plan, off);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [cpf, setCpf] = useState("");
  const [selectedBumps, setSelectedBumps] = useState<BumpId[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"pix" | "card">("pix");
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    try {
      setName((current) => current || (localStorage.getItem(NAME_KEY) ?? ""));
      // No upsell, repete os dados digitados nesta mesma aba.
      const saved = JSON.parse(sessionStorage.getItem(BUYER_KEY) ?? "{}") as Record<string, string>;
      setName((current) => current || (saved["name"] ?? ""));
      setEmail((current) => current || (saved["email"] ?? ""));
      setPhone((current) => current || (saved["phone"] ?? ""));
      setCpf((current) => current || (saved["cpf"] ?? ""));
    } catch {
      // armazenamento bloqueado: a cliente digita o nome
    }
  }, []);

  const payment = usePayment(plan);
  useEffect(() => {
    track("InitiateCheckout", { value: price / 100, currency: "BRL" });
  }, [price]);
  const paid = payment.order?.status === "paid" ? payment.order : null;
  useEffect(() => {
    if (paid) track("Purchase", { value: paid.totalCents / 100, currency: "BRL" }, paid.id);
  }, [paid]);
  // Um pedido antigo de outro preço não esconde o formulário do desconto.
  const current =
    payment.order &&
    (payment.order.plan ?? "completo") === plan &&
    (!off || payment.order.status === "paid" || payment.order.totalCents === price)
      ? payment.order
      : null;
  // Quem sai do checkout sem gerar pagamento vê o desconto da oferta.
  const back = {
    essencial: ["/volta/completo.html", "pedido-croche"],
    completo: ["/volta/completo.html", "pedido-croche"],
    colecao: ["/volta/colecao.html", "pedido-colecao"],
    negocio: ["/volta/treinamento.html", "pedido-negocio"],
  }[plan] as [string, string];
  // Quem já veio da página de desconto não volta para ela.
  useBackRedirect(!wantsOff && !payment.order ? back[0] : "", back[1]);
  const showOrderBumps = isValidEmail(email) && isValidPhone(phone);
  const total = totalCents(selectedBumps, plan, off);
  const buyer = { name, email, phone, cpf, plan, bumps: off ? [] : selectedBumps, off };
  const canPay =
    Boolean(payment.enabled) &&
    showOrderBumps &&
    isValidName(name) &&
    isValidCpf(cpf) &&
    !payment.busy;
  useEffect(() => {
    if (!isValidEmail(email) || !isValidPhone(phone) || !isValidCpf(cpf)) return;
    try {
      sessionStorage.setItem(BUYER_KEY, JSON.stringify({ name, email, phone, cpf }));
    } catch {
      // armazenamento bloqueado: a cliente digita de novo
    }
  }, [name, email, phone, cpf]);
  const missing = [
    !isValidName(name) && "nome",
    !isValidCpf(cpf) && "CPF válido",
    !isValidEmail(email) && "e-mail válido",
    !isValidPhone(phone) && "telefone com DDD",
  ].filter(Boolean);
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#fff8ed_0%,_#f5eee3_48%,_#efe5d7_100%)] px-4 pb-10 pt-4 text-[#382b21]">
      <div className="mx-auto max-w-xl">
        <div className="mb-4 rounded-xl border border-[#a91f2b] bg-gradient-to-r from-[#8f1724] via-[#bd2935] to-[#8f1724] px-4 py-3 text-center text-white shadow-sm">
          {wantsOff && offLeft !== null ? (
            <p className="text-sm font-bold">
              {off ? (
                <>
                  Seu desconto termina em{" "}
                  <span className="rounded-md bg-[#fff8eb] px-3 py-1 font-mono text-2xl font-extrabold text-[#8f1724]">
                    {clock(offLeft)}
                  </span>
                </>
              ) : (
                "O tempo do desconto terminou. O valor voltou ao preço normal."
              )}
            </p>
          ) : (
            <>
              <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#e8d2a8]">
                Condição especial disponível nesta visita
              </p>
              <div className="mt-1 flex items-center justify-center gap-2">
                <span className="text-sm font-medium">Tempo para concluir</span>
                <span
                  className="rounded-md bg-[#fff8eb] px-3 py-1 font-mono text-2xl font-extrabold tracking-wider text-[#563b29]"
                  aria-live="off"
                >
                  {minutes}:{seconds}
                </span>
              </div>
              <p className="mt-1 text-[10px] text-[#e8d9c6]">
                A contagem começa novamente quando esta página for aberta em uma nova visita.
              </p>
            </>
          )}
        </div>

        <img
          src="/banner-checkout.webp"
          fetchPriority="high"
          alt="Aprenda hoje como transformar foto em desenho de crochê. Pagamento seguro."
          width={1400}
          height={467}
          className="mb-5 h-auto w-full rounded-2xl shadow-[0_16px_38px_rgba(82,57,35,0.13)]"
        />

        {current ? (
          <OrderPanel order={current} onRestart={payment.reset} />
        ) : (
          <>
            <section className="mb-4 rounded-2xl border border-[#eadfce] bg-white p-5 shadow-[0_8px_24px_rgba(72,51,35,0.06)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-[.15em] text-[#9a8065]">
                    SEU PEDIDO
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold text-[#493326]">
                    {PLANS[plan].title}
                  </h2>
                  <p className="mt-1 text-sm text-[#817466]">Conteúdo digital • pagamento único</p>
                </div>
                <img
                  src="/capa-produto.jpg"
                  decoding="async"
                  alt="Retrato em crochê emoldurado"
                  width={80}
                  height={80}
                  className="h-20 w-20 shrink-0 rounded-xl object-cover"
                />
              </div>
              <div className="mt-4 flex items-end justify-between border-t border-[#eee5d9] pt-4">
                <span className="text-sm text-[#75685b]">Valor do acesso</span>
                <span className="text-right">
                  {off && (
                    <span className="block text-sm text-[#817466] line-through">
                      {formatBRL(PLANS[plan].cents)}
                    </span>
                  )}
                  <span className="text-2xl font-black text-[#386447]">{formatBRL(price)}</span>
                </span>
              </div>
            </section>

            <section className="mb-4 space-y-3 rounded-2xl border border-[#eadfce] bg-white p-5 shadow-[0_8px_24px_rgba(72,51,35,0.06)]">
              <div>
                <p className="text-[11px] font-bold tracking-[.15em] text-[#9a8065]">
                  PRÓXIMO PASSO
                </p>
                <h2 className="mt-1 font-extrabold text-[#493326]">Seus dados para acesso</h2>
                <p className="mt-1 text-sm text-[#817466]">Informe seus dados para continuar.</p>
              </div>
              <label className="block text-sm font-semibold text-[#554638]">
                Nome
                <input
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Seu nome"
                  className={inputClass + " mt-1.5 font-normal"}
                />
              </label>
              <label className="block text-sm font-semibold text-[#554638]">
                CPF
                <input
                  inputMode="numeric"
                  value={cpf}
                  onChange={(event) => setCpf(event.target.value)}
                  placeholder="000.000.000-00"
                  className={inputClass + " mt-1.5 font-normal"}
                />
              </label>
              <div className="space-y-1.5">
                <label htmlFor="checkout-email" className="text-sm font-semibold text-[#554638]">
                  E-mail
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="seuemail@gmail.com"
                  className="w-full rounded-xl border border-[#ded4c6] bg-[#fffdfa] px-3 py-3 text-base outline-none transition focus:border-[#8b704d] focus:ring-2 focus:ring-[#8b704d]/15"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="checkout-phone" className="text-sm font-semibold text-[#554638]">
                  Telefone (WhatsApp)
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="(00) 00000-0000"
                  className="w-full rounded-xl border border-[#ded4c6] bg-[#fffdfa] px-3 py-3 text-base outline-none transition focus:border-[#8b704d] focus:ring-2 focus:ring-[#8b704d]/15"
                />
              </div>
            </section>

            {isUpsell(plan) || off ? null : showOrderBumps ? (
              <section className="mb-4 space-y-3">
                <div className="px-1">
                  <p className="text-[11px] font-bold tracking-[.15em] text-[#9a8065]">
                    EXTRAS OPCIONAIS
                  </p>
                  <h2 className="mt-1 text-lg font-extrabold text-[#493326]">
                    Deixe seu kit ainda mais completo
                  </h2>
                  <p className="text-sm text-[#817466]">
                    Selecione os materiais extras que deseja adicionar.
                  </p>
                </div>
                {ORDER_BUMPS.map((bump) => {
                  const checked = selectedBumps.includes(bump.id);
                  return (
                    <label
                      key={bump.title}
                      className={
                        "flex cursor-pointer gap-3 rounded-2xl border-2 p-4 shadow-sm transition " +
                        (checked ? "border-[#63866a] bg-[#f2f7f0]" : "border-[#e6d8c5] bg-white")
                      }
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setSelectedBumps((current) =>
                            event.target.checked
                              ? [...current, bump.id]
                              : current.filter((item) => item !== bump.id),
                          )
                        }
                        className="mt-1 h-5 w-5 shrink-0 accent-[#386447]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-[#493326]">{bump.title}</span>
                        <span className="mt-1 block text-sm text-[#817466]">
                          {bump.description}
                        </span>
                        <span className="mt-2 block font-extrabold text-[#386447]">
                          + {formatBRL(bump.cents)}
                        </span>
                      </span>
                      <span className="text-lg" aria-hidden="true">
                        ＋
                      </span>
                    </label>
                  );
                })}
              </section>
            ) : (
              <div className="mb-4 rounded-2xl border border-dashed border-[#d8c7ae] bg-[#f9f4eb] p-4 text-center text-sm text-[#817466]">
                Preencha o e-mail e o WhatsApp para visualizar os quatro materiais extras.
              </div>
            )}

            <section className="space-y-4 rounded-2xl border border-[#eadfce] bg-white p-5 shadow-[0_8px_24px_rgba(72,51,35,0.06)]">
              <h2 className="font-extrabold text-[#493326]">Forma de pagamento</h2>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["pix", "Pix", Diamond],
                    ["card", "Cartão de crédito", CreditCard],
                  ] as const
                ).map(([method, title, Icon]) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    aria-pressed={paymentMethod === method}
                    className={
                      "flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-1 py-3 text-[13px] font-bold text-[#1f3350] transition " +
                      (paymentMethod === method
                        ? "border-[#3b9ee0] bg-[#f3f9fe] ring-1 ring-[#3b9ee0]"
                        : "border-[#dfe3e8] bg-white")
                    }
                  >
                    <Icon
                      aria-hidden="true"
                      size={18}
                      className={method === "pix" ? "fill-[#3cbfae] text-[#3cbfae]" : ""}
                    />
                    {title}
                  </button>
                ))}
              </div>
              {payment.error && (
                <p role="alert" className="text-center text-sm font-semibold text-[#9f2937]">
                  {payment.error}
                </p>
              )}
              {payment.busy && (
                <p role="status" className="text-center text-sm font-semibold">
                  Processando pagamento...
                </p>
              )}
              {paymentMethod === "pix" && payment.enabled && missing.length > 0 && (
                <p role="status" className="text-sm font-semibold text-[#9f2937]">
                  Para continuar, falta: {missing.join(", ")}.
                </p>
              )}
              {paymentMethod === "card" && payment.cardEnabled ? (
                <CardForm
                  disabled={!canPay}
                  label={payment.busy ? "Processando..." : "Comprar agora"}
                  notice={
                    missing.length > 0
                      ? `Preencha os dados de contato para liberar o cartão. Falta: ${missing.join(", ")}.`
                      : undefined
                  }
                  onPay={(card) => payment.pay(buyer, card)}
                />
              ) : (
                <button
                  type="button"
                  disabled={!canPay || paymentMethod === "card"}
                  onClick={() => void payment.pay(buyer)}
                  className="w-full rounded-xl bg-[#386447] px-4 py-4 font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-75"
                >
                  {paymentMethod === "pix" ? "Continuar para Pix" : "Continuar para cartão"}
                </button>
              )}
              {payment.enabled === false && (
                <p className="text-center text-xs text-[#918579]">
                  Pagamento ainda em configuração. Nenhuma cobrança será realizada nesta versão.
                </p>
              )}
            </section>

            <section className="mt-4 rounded-2xl border border-[#eadfce] bg-white p-5 shadow-[0_8px_24px_rgba(72,51,35,0.06)]">
              <h2 className="font-extrabold text-[#1f3350]">Resumo</h2>
              {[
                { title: PLANS[plan].title, cents: PLANS[plan].cents },
                ...ORDER_BUMPS.filter((bump) => selectedBumps.includes(bump.id)),
              ].map((item) => (
                <div
                  key={item.title}
                  className="mt-3 flex items-start justify-between gap-3 text-sm text-[#65594d]"
                >
                  <span>{item.title}</span>
                  <span className="shrink-0">{formatBRL(item.cents)}</span>
                </div>
              ))}
              <div className="mt-3 flex items-center justify-between border-t border-[#eee5d9] pt-3 font-extrabold text-[#1f3350]">
                <span>Total</span>
                <span className="text-lg">{formatBRL(total)}</span>
              </div>
            </section>

            <section className="mt-5 space-y-3">
              <div className="px-1">
                <h2 className="text-lg font-extrabold text-[#493326]">Avaliações</h2>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    image: "inspiracao-01.webp",
                    text: "Consegui transformar uma foto especial em uma ideia linda para o crochê!",
                    stars: 5,
                  },
                  {
                    image: "inspiracao-02.webp",
                    text: "Adorei ver como a peça pode carregar uma lembrança tão querida.",
                    stars: 4,
                  },
                  {
                    image: "inspiracao-03.webp",
                    text: "Já fiquei com vontade de escolher outra foto para meu próximo projeto.",
                    stars: 5,
                  },
                  {
                    image: "inspiracao-04.webp",
                    text: "Uma inspiração delicada para criar algo feito à mão.",
                    stars: 4,
                  },
                  {
                    image: "inspiracao-05.webp",
                    text: "As cores deixam cada ideia com um toque especial.",
                    stars: 5,
                  },
                  {
                    image: "inspiracao-06.webp",
                    text: "Uma forma criativa de guardar momentos importantes.",
                    stars: 4,
                  },
                  {
                    image: "inspiracao-07.webp",
                    text: "Achei a proposta muito bonita para presentear alguém.",
                    stars: 5,
                  },
                ].map((item, index) => (
                  <article
                    key={item.image}
                    className="flex items-start gap-2 rounded-xl border border-[#eadfce] bg-white p-2.5 shadow-[0_4px_12px_rgba(72,51,35,0.045)]"
                  >
                    <img
                      src={`/images/inspiracoes/${item.image}`}
                      alt={`Inspiração de crochê ${index + 1}`}
                      loading="lazy"
                      decoding="async"
                      className="h-14 w-14 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0">
                      <div
                        className="flex items-center gap-0.5 text-[13px] leading-none text-[#e0a52f]"
                        aria-label={`${item.stars} de 5 estrelas`}
                      >
                        {Array.from({ length: 5 }, (_, star) => (
                          <span key={star}>{star < item.stars ? "★" : "☆"}</span>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[11px] leading-snug text-[#65594d]">
                        “{item.text}”
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
        <p className="mt-5 text-center text-xs text-[#918579]">
          <a href="/oferta" className="underline underline-offset-2">
            Voltar para a página de apresentação
          </a>
        </p>
      </div>
    </main>
  );
}
