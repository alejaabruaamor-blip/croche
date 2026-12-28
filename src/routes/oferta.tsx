import { createFileRoute } from "@tanstack/react-router";
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { offerHtml } from "@/offer-content";

export const Route = createFileRoute("/oferta")({
  head: () => ({
    meta: [
      { title: "Kit Pintura em Crochê: da sua foto ao gráfico, ponto por ponto" },
      {
        name: "description",
        content:
          "Escolha uma foto especial, gere seu gráfico e transforme cada ponto em uma peça com história.",
      },
      { property: "og:title", content: "Retrato em Crochê — sua foto, ponto por ponto" },
      {
        property: "og:description",
        content:
          "Conheça a ferramenta Foto para Gráfico, os materiais de apoio e os acessos disponíveis.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        property: "og:image",
        content:
          "https://applefy.b-cdn.net/00000000-0000-0000-0000-000000000001/retratoemcroche/1794089186451-06---Retrato-em-Croche---Caixa-tablet-e-iPhone---1x1.webp",
      },
      {
        name: "twitter:image",
        content:
          "https://applefy.b-cdn.net/00000000-0000-0000-0000-000000000001/retratoemcroche/1794089186451-06---Retrato-em-Croche---Caixa-tablet-e-iPhone---1x1.webp",
      },
    ],
  }),
  component: Index,
});

declare global {
  interface Window {
    backRedirect?: (to: string, bought?: string) => () => void;
  }
}

const OfferContent = memo(function OfferContent({
  containerRef,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  return <div ref={containerRef} dangerouslySetInnerHTML={{ __html: offerHtml }} />;
});

function Index() {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // Back redirect: quem toca em "voltar" vê o plano de R$ 10,90 antes de sair.
  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    const start = () => {
      if (!cancelled) stop = window.backRedirect?.("/checkout?plano=essencial", "pedido-croche");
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
  }, []);

  useEffect(() => {
    setReady(true);
    const root = container.current;
    if (!root) return;
    const video = root.querySelector("video");
    const overlay = root.querySelector<HTMLButtonElement>(".pl-capa");
    const gallery = root.querySelector<HTMLButtonElement>("[data-gallery-toggle]");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video?.pause();
      root.querySelector(".lp")?.classList.add("gallery-paused");
      if (gallery) {
        gallery.textContent = "Reproduzir galeria";
        gallery.setAttribute("aria-pressed", "true");
      }
    } else if (video) {
      video.muted = true;
      void video.play().catch(() => {
        video.controls = true;
      });
    }
    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest("[data-purchase]");
      if (button) {
        event.preventDefault();
        window.location.assign(
          button.getAttribute("data-purchase") === "essencial"
            ? "/checkout?plano=essencial"
            : "/checkout",
        );
      }
      if (event.target.closest(".pl-capa") && video) {
        video.muted = false;
        video.currentTime = 0;
        video.controls = true;
        void video
          .play()
          .then(() => {
            if (overlay) overlay.hidden = true;
          })
          .catch(() => {
            if (overlay) overlay.hidden = true;
          });
      }
      if (event.target.closest("[data-gallery-toggle]") && gallery) {
        const paused = root.querySelector(".lp")?.classList.toggle("gallery-paused") ?? false;
        gallery.textContent = paused ? "Reproduzir galeria" : "Pausar galeria";
        gallery.setAttribute("aria-pressed", String(paused));
      }
    };
    root.addEventListener("click", handleClick);
    return () => {
      root.removeEventListener("click", handleClick);
      video?.pause();
    };
  }, []);

  return (
    <>
      <div data-testid={ready ? "offer-ready" : "offer-loading"}>
        <OfferContent containerRef={container} />
      </div>
    </>
  );
}
