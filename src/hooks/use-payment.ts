import { useCallback, useEffect, useRef, useState } from "react";

import type { BumpId, OrderView } from "@/lib/catalog";

export type CardData = {
  token: string;
  paymentMethodId: string;
  issuerId?: string;
  installments: number;
  identification?: { type: string; number: string };
};

type PayInput = { email: string; phone: string; bumps: BumpId[] } & (
  { method: "pix" } | { method: "card"; card: CardData }
);

const STORAGE_KEY = "pedido-croche";

function remember(id: string | null) {
  try {
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // armazenamento bloqueado: o pedido vale só enquanto a página estiver aberta
  }
}

function recall() {
  const fromUrl = new URLSearchParams(window.location.search).get("pedido");
  if (fromUrl) return fromUrl;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const body = (await response.json()) as OrderView & { error?: string };
  if (!response.ok) throw new Error(body.error ?? "Não foi possível concluir.");
  return body;
}

export function usePayment() {
  const [config, setConfig] = useState<{ enabled: boolean; publicKey: string | null }>();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Mantido entre repetições da MESMA tentativa, para não cobrar duas vezes.
  const attempt = useRef<{ key: string; id: string } | null>(null);

  useEffect(() => {
    void fetch("/api/pagamentos")
      .then((response) => response.json())
      .then(setConfig)
      .catch(() => setConfig({ enabled: false, publicKey: null }));
    const saved = recall();
    if (saved) {
      void request(`/api/pagamentos?pedido=${encodeURIComponent(saved)}`)
        .then(setOrder)
        .catch(() => undefined);
    }
  }, []);

  const pendingId = order?.status === "pending" ? order.id : null;
  useEffect(() => {
    if (!pendingId) return;
    const timer = window.setInterval(() => {
      void request(`/api/pagamentos?pedido=${pendingId}`)
        .then(setOrder)
        .catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [pendingId]);

  const pay = useCallback(async (input: PayInput) => {
    const key = JSON.stringify([
      input.email,
      input.bumps,
      input.method,
      input.method === "card" ? input.card.token : "",
    ]);
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() };
    const orderId = attempt.current.id;
    setBusy(true);
    setError("");
    try {
      const result = await request("/api/pagamentos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId, ...input }),
      });
      remember(result.id);
      setOrder(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir.");
    } finally {
      setBusy(false);
    }
  }, []);

  const reset = useCallback(() => {
    attempt.current = null;
    remember(null);
    window.history.replaceState(window.history.state, "", "/checkout?lc=upgrade-completo");
    setOrder(null);
    setError("");
  }, []);

  return {
    enabled: config?.enabled,
    publicKey: config?.publicKey ?? null,
    order,
    busy,
    error,
    pay,
    reset,
  };
}
