import { useCallback, useEffect, useRef, useState } from "react";

import { isUpsell, type BumpId, type OrderView, type PlanId } from "@/lib/catalog";
import { savedUtm, step } from "@/lib/tracking";

export type Buyer = {
  name: string;
  email: string;
  phone: string;
  cpf: string;
  plan: PlanId;
  bumps: BumpId[];
  /** Preço com desconto, vindo das páginas de "voltar". */
  off?: boolean;
};

export type Card = {
  holderName: string;
  cardNumber: string;
  cvv: string;
  expMonth: string;
  expYear: string;
};

type CaktoSdk = {
  createToken: (card: Card) => Promise<{ cardToken: string }>;
  initAntifraud: () => Promise<unknown>;
  completeAntifraudProfile: () => Promise<unknown>;
  getAntifraudReference: () => string;
};

declare global {
  interface Window {
    Cakto?: { CaktoSDK: new (options: { client_id: string }) => CaktoSdk };
  }
}

const SDK_URL = "https://cakto-sdk.pages.dev/cakto-sdk.min.js";
let sdkPromise: Promise<CaktoSdk> | undefined;

/** Uma única instância por página, com o antifraude iniciado cedo. */
function loadSdk(clientId: string) {
  sdkPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("SDK indisponível"));
    };
    document.head.appendChild(script);
  })
    .then(async () => {
      if (!window.Cakto) throw new Error("SDK indisponível");
      const sdk = new window.Cakto.CaktoSDK({ client_id: clientId });
      await sdk.initAntifraud();
      return sdk;
    })
    .catch((error: unknown) => {
      sdkPromise = undefined;
      throw error;
    });
  return sdkPromise;
}

const ORDER_KEY = "pedido-croche";
const DEVICE_KEY = "aparelho-croche";

/** O upsell tem chave própria para não apagar os links da compra principal. */
const orderKey = (plan: PlanId) => (isUpsell(plan) ? `pedido-${plan}` : ORDER_KEY);

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // armazenamento bloqueado: vale só enquanto a página estiver aberta
  }
}

function fingerprint() {
  const saved = stored(DEVICE_KEY) ?? crypto.randomUUID();
  store(DEVICE_KEY, saved);
  return saved;
}

function savedOrder(plan: PlanId): OrderView | null {
  try {
    return JSON.parse(stored(orderKey(plan)) ?? "null") as OrderView | null;
  } catch {
    return null;
  }
}

async function request<T>(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? "Não foi possível concluir.");
  return body;
}

export function usePayment(plan: PlanId) {
  const [config, setConfig] = useState<{ enabled: boolean; sdkClientId: string | null }>();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Mantido entre repetições da MESMA tentativa, para não cobrar duas vezes.
  const attempt = useRef<{ key: string; id: string } | null>(null);

  const show = useCallback(
    (next: OrderView) => {
      setOrder((previous) => {
        // A consulta não devolve o código Pix: mantém o que veio na criação.
        const pixCode = next.pixCode ?? (previous?.id === next.id ? previous.pixCode : undefined);
        const merged = { ...next, ...(next.status === "pending" && pixCode ? { pixCode } : {}) };
        store(orderKey(plan), JSON.stringify(merged));
        return merged;
      });
    },
    [plan],
  );

  const refresh = useCallback(
    (ref: string) =>
      request<OrderView>(`/api/pagamentos?pedido=${encodeURIComponent(ref)}`)
        .then(show)
        .catch(() => undefined),
    [show],
  );

  useEffect(() => {
    void request<{ enabled: boolean; sdkClientId: string | null }>("/api/pagamentos")
      .then((value) => {
        setConfig(value);
        if (value.enabled && value.sdkClientId) {
          void loadSdk(value.sdkClientId).catch(() => undefined);
        }
      })
      .catch(() => setConfig({ enabled: false, sdkClientId: null }));
    const saved = savedOrder(plan);
    if (saved) {
      setOrder(saved);
      void refresh(saved.ref);
    }
  }, [plan, refresh]);

  const pendingRef = order?.status === "pending" ? order.ref : null;
  useEffect(() => {
    if (!pendingRef) return;
    const timer = window.setInterval(() => void refresh(pendingRef), 5000);
    return () => window.clearInterval(timer);
  }, [pendingRef, refresh]);

  const pay = useCallback(
    async (buyer: Buyer, card?: Card) => {
      setBusy(true);
      setError("");
      try {
        const key = JSON.stringify([buyer, card ?? "pix"]);
        if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
        let cardData: { token: string; antifraud: string } | undefined;
        if (card) {
          if (!config?.sdkClientId) throw new Error("Cartão indisponível. Use o Pix.");
          // Número e CVV vão direto para a Cakto; o nosso servidor só recebe o token.
          const sdk = await loadSdk(config.sdkClientId);
          const { cardToken } = await sdk.createToken(card);
          await sdk.completeAntifraudProfile();
          cardData = { token: cardToken, antifraud: sdk.getAntifraudReference() };
          // Token é de uso único: cada envio de cartão é uma tentativa nova.
          attempt.current = { key, id: crypto.randomUUID() };
        }
        show(
          await request<OrderView>("/api/pagamentos", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              ...buyer,
              utm: savedUtm(),
              orderId: attempt.current.id,
              fingerprint: fingerprint(),
              method: card ? "card" : "pix",
              ...(cardData ? { card: cardData } : {}),
            }),
          }),
        );
        step("pix");
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Não foi possível concluir.");
      } finally {
        setBusy(false);
      }
    },
    [config, show],
  );

  const reset = useCallback(() => {
    attempt.current = null;
    store(orderKey(plan), null);
    setOrder(null);
    setError("");
  }, [plan]);

  return {
    enabled: config?.enabled,
    cardEnabled: Boolean(config?.sdkClientId),
    order,
    busy,
    error,
    pay,
    reset,
  };
}
