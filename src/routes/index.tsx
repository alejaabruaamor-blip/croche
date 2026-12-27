import { track } from "@/lib/tracking";
import { NAME_KEY } from "@/lib/catalog";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowLeft, Check, Heart } from "lucide-react";
import { getQuizResult, quizQuestions } from "@/lib/quiz";

export const Route = createFileRoute("/")({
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

function Index() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [started, setStarted] = useState(false);
  const firstName = name.trim().split(/\s+/)[0] ?? "";
  useEffect(() => {
    setReady(true);
  }, []);
  const question = quizQuestions[step];
  const result = getQuizResult(answers);
  return (
    <main className="crochet-quiz" data-testid={ready ? "quiz-ready" : "quiz-loading"}>
      <header className="quiz-header">
        <span className="quiz-brand">
          <Heart size={22} /> Retrato em Crochê
        </span>
        <span className="quiz-header-note">Sua história, ponto por ponto</span>
      </header>
      <div className="quiz-layout">
        <aside className="quiz-inspiration">
          <img
            src="https://applefy.b-cdn.net/00000000-0000-0000-0000-000000000001/retratoemcroche/1794607576704-c-bebe.webp"
            alt="Retrato de um bebê feito em crochê e emoldurado"
            fetchPriority="high"
          />
          <div className="quiz-photo-caption">
            <span>DA FOTO AO PRIMEIRO PONTO</span>
            <h2>
              Uma lembrança.
              <br />
              Milhares de pontos.
              <br />
              <em>Feitos por você.</em>
            </h2>
          </div>
        </aside>
        <section className="quiz-card" aria-live="polite">
          {!started ? (
            <form
              className="quiz-intro"
              onSubmit={(event) => {
                event.preventDefault();
                if (!firstName) return;
                try {
                  localStorage.setItem(NAME_KEY, name.trim());
                } catch {
                  // armazenamento bloqueado: o checkout pede o nome de novo
                }
                setStarted(true);
                track("Lead");
              }}
            >
              <span className="quiz-eyebrow">ANTES DE COMEÇAR</span>
              <h1>Transforme uma foto especial em crochê, ponto por ponto</h1>
              <p className="quiz-description">
                Responda 4 perguntas rápidas para descobrir por onde começar. Depois, assista ao
                vídeo e conheça a ferramenta.
              </p>
              <ul className="quiz-intro-list">
                <li>
                  <Check size={15} aria-hidden="true" /> A ferramenta gera o gráfico com as cores a
                  partir da sua foto
                </li>
                <li>
                  <Check size={15} aria-hidden="true" /> Você não precisa saber desenhar
                </li>
                <li>
                  <Check size={15} aria-hidden="true" /> Para fazer a peça, é preciso saber ponto
                  baixo
                </li>
              </ul>
              <label className="quiz-name-label" htmlFor="quiz-name">
                Como você se chama?
              </label>
              <input
                id="quiz-name"
                className="quiz-name-input"
                type="text"
                autoComplete="given-name"
                placeholder="Digite seu nome"
                maxLength={40}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
              <button type="submit" className="quiz-next" disabled={!ready || !firstName}>
                Começar
                <ArrowRight size={18} />
              </button>
              <div className="quiz-bottom">
                <span>Leva menos de 1 minuto · Sem enviar fotos</span>
              </div>
            </form>
          ) : question ? (
            <>
              <div className="quiz-progress-label">
                <span>SEU PRIMEIRO PROJETO</span>
                <span>{step + 1} de 4</span>
              </div>
              <div
                className="quiz-progress"
                role="progressbar"
                aria-label="Progresso do quiz"
                aria-valuenow={step + 1}
                aria-valuemin={0}
                aria-valuemax={4}
              >
                <span style={{ width: `${((step + 1) / 4) * 100}%` }} />
              </div>
              <span className="quiz-eyebrow">VAMOS CRIAR ALGO SEU, {firstName.toUpperCase()}</span>
              <h1>{question.title}</h1>
              <p className="quiz-description">{question.description}</p>
              <div className="quiz-options">
                {question.options.map((option, index) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={answers[step] === index}
                    className="quiz-option"
                    onClick={() =>
                      setAnswers((previous) => {
                        const next = [...previous];
                        next[step] = index;
                        return next;
                      })
                    }
                  >
                    <span className="quiz-option-icon" aria-hidden="true">
                      {question.icons[index]}
                    </span>
                    <span>{option}</span>
                    <span className="quiz-option-check">
                      {answers[step] === index && <Check size={15} />}
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="quiz-next"
                disabled={answers[step] === undefined}
                onClick={() => setStep((previous) => previous + 1)}
              >
                {step === 3 ? "Ver meu resultado" : "Continuar"}
                <ArrowRight size={18} />
              </button>
              <div className="quiz-bottom">
                {step > 0 ? (
                  <button type="button" onClick={() => setStep((previous) => previous - 1)}>
                    <ArrowLeft size={14} /> Voltar
                  </button>
                ) : (
                  <span>4 perguntas rápidas · Sem enviar fotos</span>
                )}
              </div>
            </>
          ) : (
            <div className="quiz-result">
              <span className="quiz-result-icon">
                <Check size={28} />
              </span>
              <span className="quiz-eyebrow">{firstName.toUpperCase()}, SEU PONTO DE PARTIDA</span>
              <h1>{result.title}</h1>
              <p className="quiz-description">{result.description}</p>
              <div className="quiz-project">
                <span>SUA IDEIA DE PROJETO</span>
                <strong>{result.project}</strong>
                <p>{result.image}</p>
              </div>
              <p className="quiz-guidance">{result.guidance}</p>
              <Link to="/oferta" className="quiz-next">
                Conhecer a ferramenta e ver a oferta
                <ArrowRight size={18} />
              </Link>
              <p className="quiz-result-note">
                Veja o vídeo, o que está incluído e os dois acessos.
              </p>
              <button
                type="button"
                className="quiz-restart"
                onClick={() => {
                  setStep(0);
                  setAnswers([]);
                }}
              >
                Refazer minhas respostas
              </button>
            </div>
          )}
        </section>
      </div>
      <footer className="quiz-footer">Feito para quem quer transformar carinho em crochê.</footer>
    </main>
  );
}
