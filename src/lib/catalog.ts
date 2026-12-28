// Preços em centavos. O servidor calcula o total só a partir desta tabela.
export const PLANS = {
  essencial: {
    title: "Acesso Essencial — Retrato em Crochê",
    cents: 1090,
  },
  completo: {
    title: "Acesso Completo — Retrato em Crochê",
    cents: 2990,
    offCents: 1999,
  },
  // Upsell oferecido depois da compra aprovada. Não aceita adicionais.
  colecao: {
    title: "Coleção Premium — 300 Gráficos",
    cents: 1799,
    offCents: 1299,
  },
  negocio: {
    title: "Do Crochê às Vendas — Treinamento",
    cents: 2799,
    offCents: 1999,
  },
} as const;

export type PlanId = keyof typeof PLANS;

/** Ofertas feitas depois da compra principal: sem adicionais e com pedido separado. */
export const isUpsell = (plan: PlanId) => plan === "colecao" || plan === "negocio";

export const ORDER_BUMPS = [
  {
    id: "fe",
    title: "Pack Fé — 60 Gráficos de Devoção",
    description: "Nossa Senhora Aparecida, Sagrado Coração de Jesus, terços e muito mais.",
    cents: 999,
  },
  {
    id: "natal",
    title: "Pack Natal — 60 Gráficos Natalinos",
    description: "Papai Noel, Jesus, renas, guirlandas e presépios.",
    cents: 999,
  },
  {
    id: "bebe",
    title: "Pack Bebê — 60 Gráficos para Maternidade",
    description: "Ursinhos, coelhinhos, arco-íris e desenhos delicados.",
    cents: 999,
  },
  {
    id: "papelaria",
    title: "Kit Papelaria para Crochê — Etiquetas e Cartões",
    description: "Etiquetas e cartões para entregar suas peças com ainda mais capricho.",
    cents: 999,
  },
] as const;

export type BumpId = (typeof ORDER_BUMPS)[number]["id"];

/** Preço com o desconto das páginas de "voltar". Null se o plano não tem. */
export function offCents(plan: PlanId): number | null {
  const item = PLANS[plan];
  return "offCents" in item ? item.offCents : null;
}

export function totalCents(bumps: readonly string[], plan: PlanId = "completo", off = false) {
  // A oferta com desconto é fechada: sem adicionais.
  if (off) return offCents(plan) ?? PLANS[plan].cents;
  return ORDER_BUMPS.reduce<number>(
    (sum, bump) => (bumps.includes(bump.id) ? sum + bump.cents : sum),
    PLANS[plan].cents,
  );
}

export const formatBRL = (cents: number) => `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`;

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const isValidPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").length;
  return digits >= 10 && digits <= 13;
};

export const isValidName = (value: string) => value.trim().length >= 2;

/** Onde a pressel guarda o nome para o checkout preencher sozinho. */
export const NAME_KEY = "nome-croche";

/** CPF com os dois dígitos verificadores corretos. */
export function isValidCpf(value: string) {
  const cpf = value.replace(/\D/g, "");
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  return [9, 10].every((size) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(cpf[i]) * (size + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(cpf[size]);
  });
}

/** Dígito verificador do cartão (Luhn). */
export function isValidCardNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  [...digits].reverse().forEach((char, index) => {
    const n = Number(char) * (index % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

export type OrderStatus = "pending" | "paid" | "rejected" | "cancelled" | "refunded";

export type OrderView = {
  id: string;
  /** Referência assinada pelo servidor, usada para consultar o pedido. */
  ref: string;
  status: OrderStatus;
  method: "pix" | "card";
  plan: PlanId;
  totalCents: number;
  pixCode?: string;
  links?: { title: string; url: string }[];
};
