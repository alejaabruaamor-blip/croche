import { track, step as countStep } from "@/lib/tracking";
import { useBackRedirect } from "@/lib/back-redirect";
import { NAME_KEY } from "@/lib/catalog";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
  // Quem toca em "voltar" já na entrada vê o acesso completo com desconto.
  useBackRedirect("/volta/completo.html", "pedido-croche");

  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [ready, setReady] = useState(false);
  const [name, setName] = useState("");
  const [started, setStarted] = useState(false);
  const [missingName, setMissingName] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const firstName = name.trim().split(/\s+/)[0] ?? "";
  useEffect(() => {
    setReady(true);
  }, []);
  const question = quizQuestions[step];
  const result = getQuizResult(answers);
  const finished = started && !question;
  useEffect(() => {
    if (finished) countStep("quiz");
  }, [finished]);
  return (
    <main className="crochet-quiz" data-testid={ready ? "quiz-ready" : "quiz-loading"}>
      <header className="quiz-header">
        <span className="quiz-brand">
          <Heart size={22} /> Retrato em Crochê
        </span>
        <span className="quiz-header-note">Sua história, ponto por ponto</span>
      </header>
      <div className={started ? "quiz-layout" : "quiz-layout is-intro"}>
        <aside className="quiz-inspiration">
          {started ? (
            <>
              <img
                src="https://applefy.b-cdn.net/00000000-0000-0000-0000-000000000001/retratoemcroche/1794607576704-c-bebe.webp"
                alt="Retrato de um bebê feito em crochê e emoldurado"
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
            </>
          ) : (
            <>
              <img
                src="/images/pressel/03.webp"
                alt="Foto de um gato no celular ao lado do mesmo gato feito em crochê"
                fetchPriority="high"
              />
              <span className="quiz-photo-badge">Da foto ao crochê</span>
            </>
          )}
        </aside>
        <section className="quiz-card" aria-live="polite">
          {!started ? (
            <form
              className="quiz-intro"
              onSubmit={(event) => {
                event.preventDefault();
                if (!firstName) {
                  setMissingName(true);
                  nameInput.current?.focus();
                  return;
                }
                try {
                  localStorage.setItem(NAME_KEY, name.trim());
                } catch {
                  // armazenamento bloqueado: o checkout pede o nome de novo
                }
                setStarted(true);
                window.scrollTo(0, 0);
                track("Lead");
                countStep("nome");
              }}
            >
              <span className="quiz-eyebrow">PARA QUEM JÁ FAZ PONTO BAIXO</span>
              <h1>
                Transforme a foto de quem você ama em um <em>quadro de crochê</em>
              </h1>
              <p className="quiz-description">
                Filho, neto, casal ou o bichinho da casa: descubra por onde começar o seu.
              </p>
              <label className="quiz-name-label" htmlFor="quiz-name">
                Como você se chama?
              </label>
              <input
                ref={nameInput}
                id="quiz-name"
                className="quiz-name-input"
                type="text"
                autoComplete="given-name"
                placeholder="Digite seu nome"
                maxLength={40}
                value={name}
                aria-invalid={missingName && !firstName}
                onChange={(event) => setName(event.target.value)}
              />
              {missingName && !firstName && (
                <p className="quiz-name-error" role="alert">
                  Digite seu nome para começar.
                </p>
              )}
              <button type="submit" className="quiz-next" disabled={!ready}>
                Quero começar
                <ArrowRight size={20} />
              </button>
              <div className="quiz-bottom">
                <span>4 perguntas · menos de 1 minuto · sem enviar fotos</span>
              </div>
              <h2 className="quiz-section-title">Como funciona</h2>
              <ol className="quiz-steps">
                <li>
                  <b>Escolha uma foto especial</b>
                  Nítida e com o rosto bem iluminado.
                </li>
                <li>
                  <b>A ferramenta monta o gráfico</b>
                  Com as cores, sem precisar saber desenhar.
                </li>
                <li>
                  <b>Você faz ponto por ponto</b>
                  Em ponto baixo, no seu ritmo.
                </li>
              </ol>
              <h2 className="quiz-section-title">Inspire-se</h2>
              <div className="quiz-gallery">
                {[
                  ["01", "Retratos de bebê, criança, pets e casal feitos em crochê"],
                  ["05", "Foto de uma menina no celular e o retrato dela em crochê"],
                  ["07", "Retratos de casal, bebê, cachorro e avó em crochê"],
                  ["04", "Foto de um cachorro no celular e o retrato dele em crochê"],
                ].map(([file, alt]) => (
                  <img key={file} src={`/images/pressel/${file}.webp`} alt={alt} loading="lazy" />
                ))}
              </div>
              <p className="quiz-gallery-note">Imagens ilustrativas.</p>
              <button
                type="button"
                className="quiz-next"
                onClick={() => nameInput.current?.focus()}
              >
                Fazer o meu
                <ArrowRight size={20} />
              </button>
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
