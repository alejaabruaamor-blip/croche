import { createFileRoute } from "@tanstack/react-router";
import { memo, useEffect, useRef, useState, type RefObject } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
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

const OfferContent = memo(function OfferContent({
  containerRef,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
}) {
  return <div ref={containerRef} dangerouslySetInnerHTML={{ __html: offerHtml }} />;
});

const orderBumps = [
  {
    title: "Pack Fé — 60 Gráficos de Devoção",
    description: "Nossa Senhora Aparecida, Sagrado Coração de Jesus, terços e muito mais.",
    price: 4.9,
  },
  {
    title: "Pack Natal — 60 Gráficos Natalinos",
    description: "Papai Noel, Jesus, renas, guirlandas e presépios.",
    price: 4.9,
  },
  {
    title: "Pack Bebê — 60 Gráficos para Maternidade",
    description: "Ursinhos, coelhinhos, arco-íris e desenhos delicados.",
    price: 4.9,
  },
  {
    title: "Kit Papelaria para Crochê — Etiquetas e Cartões",
    description: "Etiquetas e cartões para entregar suas peças com ainda mais capricho.",
    price: 3.9,
  },
];

function Index() {
  const container = useRef<HTMLDivElement>(null);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedBumps, setSelectedBumps] = useState<number[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"pix" | "card">("pix");

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const validPhone = phone.replace(/\D/g, "").length >= 10;
  const showOrderBumps = validEmail && validPhone;
  const total =
    29.9 + selectedBumps.reduce((sum, index) => sum + orderBumps[index].price, 0);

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
      if (event.target.closest("[data-purchase]")) {
        event.preventDefault();
        setPurchaseOpen(true);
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
      <Dialog open={purchaseOpen} onOpenChange={setPurchaseOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-0 bg-[#fffaf2] p-0 sm:max-w-xl">
          <div className="space-y-5 p-5 sm:p-7">
            <div className="rounded-lg bg-[#f8dddd] px-4 py-3 text-center">
              <p className="text-sm font-semibold text-[#9f2937]">
                Falta pouco para garantir seu acesso!
              </p>
            </div>

            <div className="rounded-xl border border-[#eadfd1] bg-white p-4">
              <DialogTitle className="text-xl font-bold text-[#293d32]">
                Retrato em Crochê — Acesso Completo
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm text-[#6c716b]">
                Acesso vitalício aos materiais e conteúdos do pacote completo.
              </DialogDescription>
              <p className="mt-3 text-2xl font-extrabold text-[#234f3a]">
                R$ 29,90 <span className="text-sm font-medium text-[#777]">pagamento único</span>
              </p>
            </div>

            <section className="space-y-3 rounded-xl border border-[#eadfd1] bg-white p-4">
              <h3 className="font-bold text-[#293d32]">Seus dados para acesso</h3>
              <div className="space-y-1.5">
                <label htmlFor="checkout-email" className="text-sm font-medium text-[#414a42]">
                  E-mail
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="seuemail@gmail.com"
                  className="w-full rounded-lg border border-[#d8d6cd] bg-white px-3 py-3 text-base text-[#26352b] outline-none transition focus:border-[#36815d] focus:ring-2 focus:ring-[#36815d]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="checkout-phone" className="text-sm font-medium text-[#414a42]">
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
                  className="w-full rounded-lg border border-[#d8d6cd] bg-white px-3 py-3 text-base text-[#26352b] outline-none transition focus:border-[#36815d] focus:ring-2 focus:ring-[#36815d]/20"
                />
              </div>
            </section>

            {showOrderBumps ? (
              <section className="space-y-3">
                <div>
                  <h3 className="text-lg font-extrabold text-[#24563e]">
                    Aproveite e adicione ao seu pedido
                  </h3>
                  <p className="text-sm text-[#72766f]">
                    Marque os materiais extras que deseja receber junto com seu acesso.
                  </p>
                </div>
                {orderBumps.map((bump, index) => {
                  const checked = selectedBumps.includes(index);
                  return (
                    <label
                      key={bump.title}
                      className={`flex cursor-pointer gap-3 rounded-xl border-2 border-dashed p-4 transition ${checked ? "border-[#39845d] bg-[#f0f7ef]" : "border-[#d8d8cf] bg-white"}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setSelectedBumps((current) =>
                            event.target.checked
                              ? [...current, index]
                              : current.filter((item) => item !== index),
                          )
                        }
                        className="mt-1 h-5 w-5 shrink-0 accent-[#28784f]"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-[#2c503b]">{bump.title}</span>
                        <span className="mt-1 block text-sm text-[#747970]">
                          {bump.description}
                        </span>
                        <span className="mt-2 block font-extrabold text-[#278052]">
                          + R$ {bump.price.toFixed(2).replace(".", ",")}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </section>
            ) : (
              <div className="rounded-xl border border-dashed border-[#d8d8cf] bg-[#f5f2eb] p-4 text-center text-sm text-[#747970]">
                Preencha o e-mail e o WhatsApp para visualizar os quatro materiais extras.
              </div>
            )}

            <section className="space-y-3 rounded-xl border border-[#eadfd1] bg-white p-4">
              <h3 className="font-bold text-[#293d32]">Forma de pagamento</h3>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("pix")}
                  aria-pressed={paymentMethod === "pix"}
                  className={`rounded-lg border-2 px-3 py-3 font-semibold transition ${paymentMethod === "pix" ? "border-[#39845d] bg-[#f0f7ef] text-[#24563e]" : "border-[#deded6] text-[#555]"}`}
                >
                  Pix
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("card")}
                  aria-pressed={paymentMethod === "card"}
                  className={`rounded-lg border-2 px-3 py-3 font-semibold transition ${paymentMethod === "card" ? "border-[#39845d] bg-[#f0f7ef] text-[#24563e]" : "border-[#deded6] text-[#555]"}`}
                >
                  Cartão
                </button>
              </div>
              <div className="flex items-center justify-between border-t border-[#eee8df] pt-3">
                <span className="font-semibold text-[#39443b]">Total do pedido</span>
                <span className="text-xl font-extrabold text-[#234f3a]">
                  R$ {total.toFixed(2).replace(".", ",")}
                </span>
              </div>
              <button
                type="button"
                disabled
                className="w-full cursor-not-allowed rounded-lg bg-[#23805a] px-4 py-3 font-bold text-white opacity-70"
                title="O gateway de pagamento ainda não foi conectado"
              >
                {paymentMethod === "pix" ? "Continuar para Pix" : "Continuar para cartão"}
              </button>
              <p className="text-center text-xs text-[#85877f]">
                Pagamento ainda em configuração. Nenhuma cobrança será realizada nesta versão.
              </p>
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
