// Preços em centavos. O servidor calcula o total só a partir desta tabela.
export const PRODUCT = { title: "Acesso Completo — Retrato em Crochê", cents: 2990 } as const;

export const ORDER_BUMPS = [
  {
    id: "fe",
    title: "Pack Fé — 60 Gráficos de Devoção",
    description: "Nossa Senhora Aparecida, Sagrado Coração de Jesus, terços e muito mais.",
    cents: 490,
  },
  {
    id: "natal",
    title: "Pack Natal — 60 Gráficos Natalinos",
    description: "Papai Noel, Jesus, renas, guirlandas e presépios.",
    cents: 490,
  },
  {
    id: "bebe",
    title: "Pack Bebê — 60 Gráficos para Maternidade",
    description: "Ursinhos, coelhinhos, arco-íris e desenhos delicados.",
    cents: 490,
  },
  {
    id: "papelaria",
    title: "Kit Papelaria para Crochê — Etiquetas e Cartões",
    description: "Etiquetas e cartões para entregar suas peças com ainda mais capricho.",
    cents: 390,
  },
] as const;

export type BumpId = (typeof ORDER_BUMPS)[number]["id"];

export function totalCents(bumps: readonly string[]) {
  return ORDER_BUMPS.reduce<number>(
    (sum, bump) => (bumps.includes(bump.id) ? sum + bump.cents : sum),
    PRODUCT.cents,
  );
}

export const formatBRL = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const isValidPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 13;
};

export type OrderStatus =
  "pending" | "paid" | "rejected" | "cancelled" | "expired" | "refunded" | "error";

export type OrderView = {
  id: string;
  status: OrderStatus;
  method: "pix" | "card";
  totalCents: number;
  statusDetail?: string;
  pix?: { qrCode: string; qrCodeBase64: string };
  links?: { title: string; url: string }[];
};
