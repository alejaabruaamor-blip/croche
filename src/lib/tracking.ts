// Rastreamento do funil: guarda as UTMs do anúncio e envia eventos ao Meta Pixel.
const UTM_KEY = "utm-croche";
export const UTM_FIELDS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "sck",
] as const;

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  loaded?: boolean;
  version?: string;
  push?: unknown;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

/** Só troca o que estava salvo quando a pessoa chega por um link com UTM. */
export function captureUtm() {
  try {
    const params = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const field of UTM_FIELDS) {
      const value = params.get(field)?.slice(0, 255);
      if (value) found[field] = value;
    }
    if (Object.keys(found).length) localStorage.setItem(UTM_KEY, JSON.stringify(found));
  } catch {
    // armazenamento bloqueado: a venda só fica sem origem
  }
}

export function savedUtm(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(UTM_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/** Fila oficial do Pixel: os eventos esperam o script carregar. */
function queue() {
  if (window.fbq) return window.fbq;
  const fbq: Fbq = (...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue?.push(args);
  };
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.push = fbq;
  window.fbq = window._fbq = fbq;
  return fbq;
}

let started = false;
// Eventos que acontecem antes de o Pixel ligar esperam aqui.
const waiting: (() => void)[] = [];

export function startPixel(pixelId: string) {
  if (started || !/^\d{5,20}$/.test(pixelId)) return;
  started = true;
  const fbq = queue();
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  fbq("init", pixelId);
  // O próprio Pixel conta as trocas de página do site.
  fbq("track", "PageView");
  for (const send of waiting.splice(0)) send();
}

/** `once` evita contar o mesmo evento de novo quando a página é recarregada. */
export function track(event: string, data: Record<string, unknown> = {}, once?: string) {
  if (typeof window === "undefined") return;
  const send = () => {
    if (once) {
      try {
        if (localStorage.getItem(`ev-${once}`)) return;
        localStorage.setItem(`ev-${once}`, "1");
      } catch {
        // sem armazenamento, conta assim mesmo
      }
    }
    queue()("track", event, data, ...(once ? [{ eventID: once }] : []));
  };
  if (started) send();
  else waiting.push(send);
}

const VISITOR_KEY = "visitante-croche";

/** Avisa o painel que esta pessoa está no site. Devolve a função que para os avisos. */
export function startPresence(path: string) {
  const page = path === "/" ? "pressel" : path.slice(1).replace(/\/.*$/, "");
  let id = "";
  try {
    id = localStorage.getItem(VISITOR_KEY) ?? "";
    if (!id) localStorage.setItem(VISITOR_KEY, (id = crypto.randomUUID()));
  } catch {
    id = crypto.randomUUID();
  }
  const send = () => {
    // Aba escondida não conta como pessoa no site.
    if (document.visibilityState !== "visible") return;
    void fetch("/api/online", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, page }),
      keepalive: true,
    }).catch(() => undefined);
  };
  send();
  const timer = setInterval(send, 45_000);
  document.addEventListener("visibilitychange", send);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", send);
  };
}

/** Conta uma etapa do funil, uma vez por pessoa a cada dia. */
export function step(name: string) {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  try {
    const key = `etapa:${name}`;
    if (localStorage.getItem(key) === day) return;
    localStorage.setItem(key, day);
  } catch {
    return; // sem armazenamento contaria a mesma pessoa várias vezes
  }
  void fetch("/api/evento", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ step: name, source: savedUtm()["utm_source"] }),
    keepalive: true,
  }).catch(() => undefined);
}
