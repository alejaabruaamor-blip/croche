import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/checkout")({
  head: () => ({ meta: [{ title: "Finalizar pedido — Retrato em Crochê" }] }),
  component: CheckoutPage,
});

const orderBumps = [
  { title: "Pack Fé — 60 Gráficos de Devoção", description: "Nossa Senhora Aparecida, Sagrado Coração de Jesus, terços e muito mais.", price: 4.9 },
  { title: "Pack Natal — 60 Gráficos Natalinos", description: "Papai Noel, Jesus, renas, guirlandas e presépios.", price: 4.9 },
  { title: "Pack Bebê — 60 Gráficos para Maternidade", description: "Ursinhos, coelhinhos, arco-íris e desenhos delicados.", price: 4.9 },
  { title: "Kit Papelaria para Crochê — Etiquetas e Cartões", description: "Etiquetas e cartões para entregar suas peças com ainda mais capricho.", price: 3.9 },
];

function CheckoutPage() {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedBumps, setSelectedBumps] = useState<number[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"pix" | "card">("pix");
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const validPhone = phone.replace(/\D/g, "").length >= 10;
  const showOrderBumps = validEmail && validPhone;
  const total = 29.9 + selectedBumps.reduce((sum, index) => sum + orderBumps[index].price, 0);

  return (
    <main className="min-h-screen bg-[#f7f1e8] px-4 py-8 text-[#293d32]">
      <div className="mx-auto max-w-xl">
        <header className="mb-5 rounded-xl bg-[#a92e3d] px-5 py-4 text-center text-white">
          <p className="text-sm font-semibold">RETRATO EM CROCHÊ</p>
          <h1 className="mt-1 text-xl font-extrabold">Finalize seu pedido</h1>
        </header>
        <section className="mb-4 rounded-xl border border-[#eadfd1] bg-white p-5">
          <p className="text-sm text-[#777]">SEU PEDIDO</p>
          <h2 className="mt-1 text-lg font-bold">Acesso Completo — Retrato em Crochê</h2>
          <p className="mt-2 text-2xl font-extrabold text-[#24563e]">R$ 29,90 <span className="text-sm font-medium text-[#777]">pagamento único</span></p>
        </section>
        <section className="mb-4 space-y-3 rounded-xl border border-[#eadfd1] bg-white p-5">
          <h2 className="font-bold">Seus dados para acesso</h2>
          <div className="space-y-1.5">
            <label htmlFor="checkout-email" className="text-sm font-medium">E-mail</label>
            <input id="checkout-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seuemail@gmail.com" className="w-full rounded-lg border border-[#d8d6cd] px-3 py-3 text-base outline-none focus:border-[#36815d] focus:ring-2 focus:ring-[#36815d]/20" />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="checkout-phone" className="text-sm font-medium">Telefone (WhatsApp)</label>
            <input id="checkout-phone" type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="(00) 00000-0000" className="w-full rounded-lg border border-[#d8d6cd] px-3 py-3 text-base outline-none focus:border-[#36815d] focus:ring-2 focus:ring-[#36815d]/20" />
          </div>
        </section>
        {showOrderBumps ? (
          <section className="mb-4 space-y-3">
            <div><h2 className="text-lg font-extrabold text-[#24563e]">Aproveite e adicione ao seu pedido</h2><p className="text-sm text-[#72766f]">Marque os materiais extras que deseja receber.</p></div>
            {orderBumps.map((bump, index) => {
              const checked = selectedBumps.includes(index);
              return (
                <label key={bump.title} className={"flex cursor-pointer gap-3 rounded-xl border-2 border-dashed p-4 transition " + (checked ? "border-[#39845d] bg-[#f0f7ef]" : "border-[#d8d8cf] bg-white")}>
                  <input type="checkbox" checked={checked} onChange={(event) => setSelectedBumps((current) => event.target.checked ? [...current, index] : current.filter((item) => item !== index))} className="mt-1 h-5 w-5 shrink-0 accent-[#28784f]" />
                  <span className="min-w-0 flex-1"><span className="block font-bold text-[#2c503b]">{bump.title}</span><span className="mt-1 block text-sm text-[#747970]">{bump.description}</span><span className="mt-2 block font-extrabold text-[#278052]">+ R$ {bump.price.toFixed(2).replace(".", ",")}</span></span>
                </label>
              );
            })}
          </section>
        ) : (
          <div className="mb-4 rounded-xl border border-dashed border-[#d8d8cf] bg-[#f5f2eb] p-4 text-center text-sm text-[#747970]">Preencha o e-mail e o WhatsApp para visualizar os quatro materiais extras.</div>
        )}
        <section className="space-y-4 rounded-xl border border-[#eadfd1] bg-white p-5">
          <h2 className="font-bold">Forma de pagamento</h2>
          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setPaymentMethod("pix")} aria-pressed={paymentMethod === "pix"} className={"rounded-lg border-2 px-3 py-3 font-semibold transition " + (paymentMethod === "pix" ? "border-[#39845d] bg-[#f0f7ef] text-[#24563e]" : "border-[#deded6] text-[#555]")}>Pix</button>
            <button type="button" onClick={() => setPaymentMethod("card")} aria-pressed={paymentMethod === "card"} className={"rounded-lg border-2 px-3 py-3 font-semibold transition " + (paymentMethod === "card" ? "border-[#39845d] bg-[#f0f7ef] text-[#24563e]" : "border-[#deded6] text-[#555]")}>Cartão</button>
          </div>
          <div className="flex items-center justify-between border-t border-[#eee8df] pt-3"><span className="font-semibold">Total do pedido</span><span className="text-xl font-extrabold text-[#234f3a]">R$ {total.toFixed(2).replace(".", ",")}</span></div>
          <button type="button" disabled className="w-full cursor-not-allowed rounded-lg bg-[#23805a] px-4 py-3 font-bold text-white opacity-70">{paymentMethod === "pix" ? "Continuar para Pix" : "Continuar para cartão"}</button>
          <p className="text-center text-xs text-[#85877f]">Pagamento ainda em configuração. Nenhuma cobrança será realizada nesta versão.</p>
        </section>
        <p className="mt-5 text-center text-xs text-[#85877f]"><a href="/oferta" className="underline">Voltar para a página de apresentação</a></p>
      </div>
    </main>
  );
}
