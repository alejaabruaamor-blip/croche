import { createFileRoute } from "@tanstack/react-router";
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
} from "@/lib/catalog";

export const Route = createFileRoute("/checkout")({
  validateSearch: (search: Record<string, unknown>): { plano?: PlanId } =>
    search["plano"] === "essencial" ? { plano: "essencial" } : {},
  head: () => ({ meta: [{ title: "Finalizar pedido — Retrato em Crochê" }] }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const plan: PlanId = Route.useSearch().plano ?? "completo";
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
    } catch {
      // armazenamento bloqueado: a cliente digita o nome
    }
  }, []);

  const payment = usePayment();
  const showOrderBumps = isValidEmail(email) && isValidPhone(phone);
  const total = totalCents(selectedBumps, plan);
  const buyer = { name, email, phone, cpf, plan, bumps: selectedBumps };
  const canPay =
    Boolean(payment.enabled) &&
    showOrderBumps &&
    isValidName(name) &&
    isValidCpf(cpf) &&
    !payment.busy;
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
        </div>

        <header className="relative mb-5 overflow-hidden rounded-2xl border border-[#d9c29f] bg-[linear-gradient(145deg,#fffdf8_0%,#f8ead5_52%,#ead1ad_100%)] px-6 py-7 text-center shadow-[0_16px_38px_rgba(82,57,35,0.13)]">
          <div className="absolute -right-7 -top-8 h-32 w-32 rounded-full border-[14px] border-[#d6b77f]/25" />
          <div className="absolute -bottom-12 -left-8 h-36 w-36 rounded-full border-[14px] border-[#a77a4c]/10" />
          <div className="relative">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#d6bd91] bg-white/75 text-4xl shadow-sm">
              🧶
            </div>
            <p className="text-[11px] font-extrabold tracking-[.22em] text-[#8b633b]">
              RETRATO EM CROCHÊ
            </p>
            <h1 className="mt-2 text-[27px] font-black leading-[1.12] tracking-tight text-[#493326] sm:text-4xl">
              SEU PEDIDO ESTÁ QUASE PRONTO
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#705943]">
              Finalize sua compra e prepare-se para criar peças cheias de carinho e personalidade.
            </p>
            <div className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border border-[#c8a875] bg-white/70 px-4 py-2 text-xs font-semibold text-[#67472e]">
              <span>✦</span> {PLANS[plan].summary} <span>✦</span>
            </div>
          </div>
        </header>

        {payment.order && (payment.order.plan ?? "completo") === plan ? (
          <OrderPanel order={payment.order} onRestart={payment.reset} />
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
                <span className="rounded-xl bg-[#f7efe2] px-3 py-2 text-2xl">🧵</span>
              </div>
              <div className="mt-4 flex items-end justify-between border-t border-[#eee5d9] pt-4">
                <span className="text-sm text-[#75685b]">Valor do acesso</span>
                <span className="text-2xl font-black text-[#386447]">
                  {formatBRL(PLANS[plan].cents)}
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

            {showOrderBumps ? (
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
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("pix")}
                  aria-pressed={paymentMethod === "pix"}
                  className={
                    "rounded-xl border-2 px-3 py-3 font-bold transition " +
                    (paymentMethod === "pix"
                      ? "border-[#63866a] bg-[#f2f7f0] text-[#386447]"
                      : "border-[#e5ddd2] text-[#65594d]")
                  }
                >
                  Pix
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("card")}
                  aria-pressed={paymentMethod === "card"}
                  className={
                    "rounded-xl border-2 px-3 py-3 font-bold transition " +
                    (paymentMethod === "card"
                      ? "border-[#63866a] bg-[#f2f7f0] text-[#386447]"
                      : "border-[#e5ddd2] text-[#65594d]")
                  }
                >
                  Cartão
                </button>
              </div>
              <div className="flex items-center justify-between border-t border-[#eee5d9] pt-3">
                <span className="font-semibold text-[#554638]">Total do pedido</span>
                <span className="text-xl font-black text-[#386447]">{formatBRL(total)}</span>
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
              {payment.enabled && missing.length > 0 && (
                <p role="status" className="text-sm font-semibold text-[#9f2937]">
                  Para continuar, falta: {missing.join(", ")}.
                </p>
              )}
              {paymentMethod === "card" && payment.cardEnabled ? (
                <CardForm
                  disabled={!canPay}
                  label={payment.busy ? "Processando..." : `Pagar ${formatBRL(total)} no cartão`}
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
