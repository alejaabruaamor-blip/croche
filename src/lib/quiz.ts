export const quizQuestions = [
  {
    title: "Como está sua experiência com crochê?",
    description: "Vamos encontrar um ponto de partida para você.",
    options: [
      "Ainda não sei fazer ponto baixo",
      "Já sei fazer ponto baixo",
      "Já faço peças e quero ir além",
    ],
    icons: ["🌱", "🧶", "✨"],
  },
  {
    title: "Qual peça você gostaria de criar primeiro?",
    description: "Imagine sua foto favorita transformada em uma peça feita à mão.",
    options: [
      "Um quadro com uma foto especial",
      "Uma almofada personalizada",
      "Uma manta ou peça com nome",
      "Ainda quero descobrir",
    ],
    icons: ["🖼️", "🐱", "💛", "💭"],
  },
  {
    title: "Que imagem tem significado para você?",
    description: "Não precisa enviar nenhuma foto agora.",
    options: [
      "Alguém da minha família",
      "Meu pet",
      "Um nome ou uma palavra",
      "Uma lembrança especial",
    ],
    icons: ["👨‍👩‍👧", "🐾", "🔤", "📷"],
  },
  {
    title: "O que você quer fazer com suas peças?",
    description: "Esta é a última pergunta. Seu primeiro projeto está mais perto.",
    options: [
      "Criar para mim, como hobby",
      "Presentear alguém especial",
      "Produzir para vender por encomenda",
    ],
    icons: ["🧶", "🎁", "🛍️"],
  },
] as const;

export function getQuizResult(answers: readonly number[]) {
  const beginner = answers[0] === 0;
  const goal = answers[3];
  return {
    title:
      goal === 2
        ? "Dê um toque pessoal às suas encomendas"
        : goal === 1
          ? "Um presente com história, feito por você"
          : "Sua próxima peça pode ter a sua história",
    description:
      goal === 2
        ? "Conheça o gráfico de fotos e os materiais de apoio sobre acabamento e formação de preço. Vender depende da sua prática, dos custos e da procura pelas peças."
        : goal === 1
          ? "A foto de alguém querido pode ser o começo de um presente único. Conheça como o gráfico orienta cada ponto da sua peça."
          : "Explore como transformar uma imagem especial em um gráfico e criar no seu próprio ritmo.",
    guidance: beginner
      ? "Para executar a peça, você precisa aprender ponto baixo. A ferramenta gera o gráfico, mas não substitui essa habilidade."
      : "Como você já conhece ponto baixo, seu próximo passo é entender a leitura do gráfico e as trocas de cor.",
    project: quizQuestions[1].options[answers[1] ?? 3] ?? "Ainda quero descobrir",
    image: quizQuestions[2].options[answers[2] ?? 3] ?? "Uma lembrança especial",
  };
}
