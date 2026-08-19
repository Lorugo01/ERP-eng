import type { ReactNode } from "react";
import { Calculator, GitCompareArrows, ListFilter } from "lucide-react";

const DESTAQUES = [
  {
    icon: ListFilter,
    titulo: "Filtros que pensam como engenheiro",
    texto:
      "Uma busca só entende código, base, unidade, faixa de preço e etapa. Salve o filtro e ele volta na próxima vez.",
  },
  {
    icon: GitCompareArrows,
    titulo: "Bases oficiais lado a lado",
    texto:
      "SINAPI e demais bases comparadas na mesma tela, com histórico mensal de preço preservado.",
  },
  {
    icon: Calculator,
    titulo: "Cálculo sem caixa-preta",
    texto:
      "Memória de cálculo linha a linha, arredondamento explícito e impacto no total geral a cada edição.",
  },
];

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-foreground p-12 text-background lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 -right-32 size-[32rem] rounded-full bg-background/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-52 -left-24 size-[28rem] rounded-full bg-background/5 blur-3xl"
        />

        <div className="relative">
          <span className="text-xl font-semibold tracking-tight">OrçaEng</span>
          <p className="mt-1 text-sm text-background/60">Orçamento de obras</p>
        </div>

        <div className="relative max-w-md space-y-8">
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance">
            A robustez de uma ferramenta técnica, com a clareza de um bom
            software.
          </h1>

          <ul className="space-y-6">
            {DESTAQUES.map(({ icon: Icon, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-background/10">
                  <Icon className="size-4.5" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-medium">{titulo}</p>
                  <p className="text-sm leading-relaxed text-background/60">
                    {texto}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-background/40">
          Bases oficiais SINAPI importadas com histórico mensal por UF e regime
          de desoneração.
        </p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
