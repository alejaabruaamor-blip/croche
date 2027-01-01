import QRCode from "qrcode";
import { useEffect, useState, type FormEvent } from "react";

import type { Card } from "@/hooks/use-payment";
import { formatBRL, isValidCardNumber, type OrderView, isUpsell } from "@/lib/catalog";

export const inputClass =
  "w-full rounded-xl border border-[#ded4c6] bg-[#fffdfa] px-3 py-3 text-base outline-none transition focus:border-[#8b704d] focus:ring-2 focus:ring-[#8b704d]/15";

const cardInput =
  "mt-1 w-full min-w-0 rounded-lg border border-[#dfe3e8] bg-[#fffdfa] px-3 py-3 text-base font-normal text-[#1f3350] outline-none placeholder:text-[#98a1ad] focus:border-[#3b9ee0] focus:ring-2 focus:ring-[#3b9ee0]/20";

/** Volta para a compra principal, no plano que a pessoa comprou. */
function mainCheckout() {
  try {
    const plan = (JSON.parse(localStorage.getItem("pedido-croche") ?? "null") as OrderView)?.plan;
    return plan === "essencial" ? "/checkout?plano=essencial" : "/checkout";
  } catch {
    return "/checkout";
  }
}

export function CardForm({
  disabled,
  label,
  notice,
  onPay,
}: {
  disabled: boolean;
  label: string;
  notice?: string | undefined;
  onPay: (card: Card) => Promise<void>;
}) {
  const [holderName, setHolderName] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const [, expMonth, expYear] =
      /^(0[1-9]|1[0-2])\/?(\d{2})$/.exec(expiry.replace(/\s/g, "")) ?? [];
    if (!isValidCardNumber(number)) return setError("Número do cartão inválido.");
    if (!expMonth || !expYear) return setError("Vencimento no formato MM/AA.");
    if (!/^\d{3,4}$/.test(cvv)) return setError("CVV inválido.");
    if (!holderName.trim()) return setError("Informe o nome impresso no cartão.");
    setError("");
    void onPay({
      holderName: holderName.trim(),
      cardNumber: number.replace(/\D/g, ""),
      cvv,
      expMonth,
      expYear,
    });
  }

  const fields = [
    ["Número do cartão", number, setNumber, "cc-number", "numeric", "0000 0000 0000 0000"],
    ["Vencimento", expiry, setExpiry, "cc-exp", "numeric", "MM / AA"],
    ["Nome impresso no cartão", holderName, setHolderName, "cc-name", "text", "Nome e sobrenome"],
    ["CVV", cvv, setCvv, "cc-csc", "numeric", "123"],
  ] as const;

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_108px] gap-x-2 gap-y-3 rounded-xl border border-[#e5e7eb] p-3">
        {fields.map(([title, value, set, autoComplete, mode, placeholder]) => (
          <label
            key={autoComplete}
            className="flex flex-col justify-end text-xs font-bold text-[#1f3350]"
          >
            {title}
            <input
              autoComplete={autoComplete}
              inputMode={mode}
              placeholder={placeholder}
              value={value}
              onChange={(event) => set(event.target.value)}
              className={cardInput}
            />
          </label>
        ))}
      </div>
      {(error || notice) && (
        <p role="alert" className="text-center text-sm font-bold text-[#d62828]">
          {error || notice}
        </p>
      )}
      <button
        type="submit"
        disabled={disabled}
        className="w-full rounded-lg bg-[#2f7d5b] px-4 py-4 text-lg font-extrabold text-white disabled:cursor-not-allowed disabled:bg-[#6aa893]"
      >
        {label}
      </button>
      <p className="text-center text-xs text-[#705943]">
        🔒 Pagamento à vista, processado pela Cakto. O site não guarda os dados do cartão.
      </p>
    </form>
  );
}

const WAIT_SECONDS = 8;

/** Depois do pagamento aprovado, leva à oferta seguinte uma vez por pedido. */
function useUpsellRedirect(order: OrderView) {
  const to =
    order.status !== "paid"
      ? ""
      : !isUpsell(order.plan)
        ? "/upsell/index.html"
        : order.plan === "colecao"
          ? "/upsell2/index.html"
          : "";
  const key = `foi-upsell:${order.id}`;
  const [seconds, setSeconds] = useState<number | null>(null);

  const done = () => {
    try {
      localStorage.setItem(key, "1");
    } catch {
      // armazenamento bloqueado
    }
  };

  useEffect(() => {
    if (!to) return;
    try {
      // Quem volta para pegar o acesso não é levado de novo.
      if (localStorage.getItem(key)) return;
    } catch {
      return;
    }
    setSeconds(WAIT_SECONDS);
  }, [to, key]);

  useEffect(() => {
    if (seconds === null) return;
    if (seconds <= 0) {
      done();
      window.location.assign(to);
      return;
    }
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => window.clearTimeout(timer);
    // O checkout redesenha a cada segundo: o temporizador só reinicia quando a contagem muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, to]);

  return {
    seconds,
    cancel: () => {
      done();
      setSeconds(null);
    },
  };
}

const MESSAGES: Record<Exclude<OrderView["status"], "pending" | "paid">, [string, string]> = {
  rejected: ["Pagamento recusado", "Confira os dados, use outro cartão ou pague com Pix."],
  cancelled: ["Pagamento expirado ou cancelado", "Gere uma nova cobrança."],
  refunded: ["Pagamento devolvido", "Este pedido foi reembolsado."],
};

export function OrderPanel({ order, onRestart }: { order: OrderView; onRestart: () => void }) {
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");
  const { pixCode } = order;
  useEffect(() => {
    // A Cakto devolve só o texto do Pix; a imagem é desenhada aqui.
    if (pixCode)
      void QRCode.toDataURL(pixCode, { width: 448, margin: 1 }).then(setQr, () => setQr(""));
  }, [pixCode]);

  const redirect = useUpsellRedirect(order);

  const [title, text] =
    order.status === "paid"
      ? ["Pagamento aprovado!", "Seu acesso está liberado abaixo. Salve estes links."]
      : order.status === "pending"
        ? order.method === "pix"
          ? ["Pix aguardando pagamento", "Escaneie o QR Code ou copie o código no app do banco."]
          : ["Pagamento em análise", "Avisaremos aqui assim que houver uma resposta."]
        : MESSAGES[order.status];

  return (
    <section
      aria-live="polite"
      className="space-y-4 rounded-2xl border border-[#e6d8c5] bg-white p-5 text-center shadow-sm"
    >
      <h2 className="text-xl font-black text-[#493326]">{title}</h2>
      <p className="text-sm text-[#817466]">{text}</p>
      <p className="text-2xl font-black text-[#386447]">{formatBRL(order.totalCents)}</p>
      <p className="break-all text-xs text-[#918579]">Pedido {order.id}</p>
      {pixCode && (
        <>
          {qr && <img src={qr} alt="QR Code do Pix" className="mx-auto h-56 w-56" />}
          <textarea
            readOnly
            aria-label="Código Pix copia e cola"
            value={pixCode}
            rows={3}
            onFocus={(event) => event.target.select()}
            className="w-full break-all rounded-xl border border-[#ded4c6] bg-[#fffdfa] p-3 text-xs"
          />
          <button
            type="button"
            onClick={() => void navigator.clipboard.writeText(pixCode).then(() => setCopied(true))}
            className="w-full rounded-xl bg-[#386447] px-4 py-4 font-extrabold text-white"
          >
            {copied ? "Código copiado!" : "Copiar código Pix"}
          </button>
        </>
      )}
      {order.links?.map((link) => (
        <a
          key={link.title}
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="block rounded-xl bg-[#386447] px-4 py-3 font-bold text-white"
        >
          Acessar: {link.title}
        </a>
      ))}
      {redirect.seconds !== null && (
        <div className="rounded-xl bg-[#fff4d6] p-3 text-sm font-bold text-[#493326]">
          <p>Em {redirect.seconds}s você vai ver uma oferta especial. Seu acesso fica salvo.</p>
          <button type="button" onClick={redirect.cancel} className="mt-1 underline">
            Ficar nesta página
          </button>
        </div>
      )}
      {order.status === "paid" && !isUpsell(order.plan) && (
        <a
          href="/upsell/index.html"
          className="block rounded-xl border-2 border-[#a91f2b] px-4 py-3 font-extrabold text-[#a91f2b]"
        >
          Oferta especial: Coleção Premium com 300 gráficos por R$ 17,99
        </a>
      )}
      {order.status === "paid" && order.plan === "colecao" && (
        <a
          href="/upsell2/index.html"
          className="block rounded-xl border-2 border-[#a91f2b] px-4 py-3 font-extrabold text-[#a91f2b]"
        >
          Oferta especial: treinamento Do Crochê às Vendas por R$ 27,99
        </a>
      )}
      {order.status === "paid" && isUpsell(order.plan) && (
        <a href={mainCheckout()} className="block font-bold text-[#386447] underline">
          Ver minha primeira compra
        </a>
      )}
      {order.status !== "paid" && (
        <button type="button" onClick={onRestart} className="font-bold text-[#386447] underline">
          {order.status === "pending" ? "Fazer outro pedido" : "Tentar novamente"}
        </button>
      )}
    </section>
  );
}
