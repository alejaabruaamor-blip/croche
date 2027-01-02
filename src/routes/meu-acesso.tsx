import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

export const Route = createFileRoute("/meu-acesso")({
  head: () => ({
    meta: [
      { title: "Meu acesso — Retrato em Crochê" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: MeuAcesso,
});

type Link = { title: string; url: string };

const field =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base text-stone-900 outline-none focus:border-emerald-700";

function MeuAcesso() {
  const [email, setEmail] = useState("");
  const [cpf, setCpf] = useState("");
  const [links, setLinks] = useState<Link[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/meu-acesso", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, cpf }),
      });
      const result = (await response.json()) as { links?: Link[]; error?: string };
      if (result.links) setLinks(result.links);
      else setError(result.error ?? "Não foi possível consultar agora.");
    } catch {
      setError("Sem conexão. Tente novamente.");
    }
    setLoading(false);
  }

  return (
    <main className="min-h-screen bg-amber-50 px-4 py-10 text-stone-900">
      <div className="mx-auto max-w-md rounded-2xl bg-white p-6 shadow-lg">
        <h1 className="text-center text-2xl font-extrabold">Meu acesso</h1>
        {links ? (
          <>
            <p className="mt-2 text-center text-stone-600">
              Compra confirmada. Toque para abrir cada material:
            </p>
            <ul className="mt-5 space-y-3">
              {links.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl bg-emerald-700 px-4 py-4 text-center font-bold text-white"
                  >
                    {link.title}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-center text-sm text-stone-500">
              Volte a esta página quando quiser para abrir de novo.
            </p>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="mt-2 text-center text-stone-600">
              Digite o e-mail e o CPF usados na compra.
            </p>
            <label className="mt-5 block font-semibold">
              E-mail
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={field}
              />
            </label>
            <label className="mt-4 block font-semibold">
              CPF
              <input
                required
                inputMode="numeric"
                maxLength={14}
                value={cpf}
                onChange={(event) => setCpf(event.target.value)}
                className={field}
              />
            </label>
            {error && (
              <p role="alert" className="mt-4 text-center font-semibold text-red-700">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="mt-5 w-full rounded-xl bg-emerald-700 py-4 text-lg font-bold text-white disabled:opacity-60"
            >
              {loading ? "Procurando..." : "Ver meu acesso"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
