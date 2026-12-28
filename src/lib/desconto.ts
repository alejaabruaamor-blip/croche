import { useEffect, useState } from "react";

// O mesmo prazo vale na página de desconto (public/volta/volta.js) e no checkout.
const MINUTES = 15;

/** Segundos que faltam para o desconto deste aparelho. Null enquanto não há prazo. */
export function useDiscountDeadline(plan: string, active: boolean) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const key = `desconto-croche:${plan}`;
    let end = 0;
    try {
      end = Number(localStorage.getItem(key));
      if (!end) localStorage.setItem(key, String((end = Date.now() + MINUTES * 60_000)));
    } catch {
      return; // sem armazenamento não há como cumprir o prazo: não mostra contador
    }
    const tick = () => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [plan, active]);
  return active ? left : null;
}

export const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
