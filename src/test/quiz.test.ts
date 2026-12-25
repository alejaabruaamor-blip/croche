import { describe, expect, it } from "vitest";
import { getQuizResult } from "@/lib/quiz";

describe("Quiz antes da oferta", () => {
  it("avisa que quem não sabe ponto baixo precisa aprender antes de executar a peça", () => {
    expect(getQuizResult([0, 0, 0, 0]).guidance).toContain("precisa aprender ponto baixo");
  });
  it("orienta quem já sabe ponto baixo para leitura e troca de cores", () => {
    expect(getQuizResult([1, 0, 0, 0]).guidance).toContain("leitura do gráfico e as trocas de cor");
  });
  it("personaliza o resultado para presentear", () => {
    expect(getQuizResult([1, 1, 1, 1]).title).toBe("Um presente com história, feito por você");
  });
  it("não promete vendas ao escolher encomendas", () => {
    expect(getQuizResult([2, 0, 0, 2]).description).toContain(
      "Vender depende da sua prática, dos custos e da procura",
    );
  });
  it("preserva a escolha da peça e da imagem", () => {
    const result = getQuizResult([1, 2, 2, 0]);
    expect(result.project).toBe("Uma manta ou peça com nome");
    expect(result.image).toBe("Um nome ou uma palavra");
  });
});
