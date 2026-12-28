import { useEffect } from "react";

declare global {
  interface Window {
    backRedirect?: (to: string, bought?: string) => () => void;
  }
}

/** Liga o /back-redirect.js numa rota do site. `to` vazio deixa desligado. */
export function useBackRedirect(to: string, bought: string) {
  useEffect(() => {
    if (!to) return;
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = () => {
      if (!cancelled) stop = window.backRedirect?.(to, bought);
    };
    if (window.backRedirect) start();
    else {
      const script = document.createElement("script");
      script.src = "/back-redirect.js?v=2";
      script.onload = start;
      document.head.appendChild(script);
    }
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [to, bought]);
}
