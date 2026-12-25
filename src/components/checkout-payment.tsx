import { useEffect, useRef, useState } from "react";

import type { CardData } from "@/hooks/use-payment";
import { formatBRL, type OrderView } from "@/lib/catalog";

type BrickData = {
  token: string;
  payment_method_id: string;
  issuer_id?: string | number;
  installments: number;
  payer?: { identification?: { type: string; number: string } };
};

type Brick = { unmount: () => void };

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      options: { locale: string },
    ) => {
      bricks: () => {
        create: (name: string, container: string, settings: unknown) => Promise<Brick>;
      };
    };
  }
}

const SDK_URL = "https://sdk.mercadopago.com/js/v2";

function loadSdk() {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("SDK indisponível"));
    };
    document.head.appendChild(script);
  });
}

/** Os campos do cartão são do Mercado Pago: número e CVV nunca passam pelo nosso servidor. */
export function CardForm({
  publicKey,
  totalCents,
  email,
  onPay,
}: {
  publicKey: string;
  totalCents: number;
  email: string;
  onPay: (card: CardData) => Promise<void>;
}) {
  const [failed, setFailed] = useState(false);
  const pay = useRef(onPay);
  pay.current = onPay;

  useEffect(() => {
    let cancelled = false;
    let brick: Brick | undefined;
    // Espera a digitação do e-mail terminar antes de montar o formulário.
    const timer = window.setTimeout(() => {
      void loadSdk()
        .then(async () => {
          if (cancelled || !window.MercadoPago) return;
          const mp = new window.MercadoPago(publicKey, { locale: "pt-BR" });
          const created = await mp.bricks().create("cardPayment", "card-brick", {
            initialization: { amount: totalCents / 100, payer: { email } },
            callbacks: {
              onReady: () => undefined,
              onError: () => undefined,
              onSubmit: (data: BrickData) =>
                pay.current({
                  token: data.token,
                  paymentMethodId: data.payment_method_id,
                  ...(data.issuer_id ? { issuerId: String(data.issuer_id) } : {}),
                  installments: data.installments,
                  ...(data.payer?.identification
                    ? { identification: data.payer.identification }
                    : {}),
                }),
            },
          });
          if (cancelled) created.unmount();
          else brick = created;
        })
        .catch(() => setFailed(true));
    }, 600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      brick?.unmount();
    };
  }, [publicKey, totalCents, email]);

  return failed ? (
    <p role="alert" className="text-center text-sm text-[#9f2937]">
      Não foi possível carregar o formulário do cartão. Recarregue a página ou use Pix.
    </p>
  ) : (
    <div id="card-brick" />
  );
}

const MESSAGES: Record<Exclude<OrderView["status"], "pending" | "paid">, [string, string]> = {
  rejected: ["Pagamento recusado", "Confira os dados, use outro cartão ou pague com Pix."],
  expired: ["Pagamento expirado", "O prazo terminou. Gere uma nova cobrança."],
  cancelled: ["Pagamento cancelado", "Nenhum valor foi confirmado. Você pode tentar de novo."],
  refunded: ["Pagamento devolvido", "Este pedido foi reembolsado."],
  error: ["Erro ao gerar a cobrança", "Confira os dados e tente novamente."],
};

export function OrderPanel({ order, onRestart }: { order: OrderView; onRestart: () => void }) {
  const [copied, setCopied] = useState(false);
  const [title, text] =
    order.status === "paid"
      ? ["Pagamento aprovado!", "Seu acesso está liberado abaixo. Salve estes links."]
      : order.status === "pending"
        ? order.pix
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
      {order.pix && (
        <>
          <img
            src={`data:image/png;base64,${order.pix.qrCodeBase64}`}
            alt="QR Code do Pix"
            className="mx-auto h-56 w-56"
          />
          <textarea
            readOnly
            aria-label="Código Pix copia e cola"
            value={order.pix.qrCode}
            rows={3}
            onFocus={(event) => event.target.select()}
            className="w-full break-all rounded-xl border border-[#ded4c6] bg-[#fffdfa] p-3 text-xs"
          />
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard.writeText(order.pix?.qrCode ?? "").then(() => {
                setCopied(true);
              })
            }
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
      {order.status !== "pending" && order.status !== "paid" && (
        <button type="button" onClick={onRestart} className="font-bold text-[#386447] underline">
          Tentar novamente
        </button>
      )}
      {order.status === "pending" && (
        <button type="button" onClick={onRestart} className="text-sm text-[#918579] underline">
          Fazer outro pedido
        </button>
      )}
    </section>
  );
}
