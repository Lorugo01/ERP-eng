import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { can } from "@orcaeng/backend/auth/access";
import { carregarProjeto } from "@orcaeng/backend/budget";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { BudgetActions } from "@/components/projetos/budget-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatarData, formatarMoeda } from "@/lib/format";
import { rotaOrcamento } from "@/lib/routes";
import { requireContext } from "@/lib/session";

interface PageProps {
  params: Promise<{ projetoId: string }>;
}

const ROTULO_STATUS = {
  RASCUNHO: "Rascunho",
  EM_REVISAO: "Em revisão",
  APROVADO: "Aprovado",
  ARQUIVADO: "Arquivado",
} as const;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { projetoId } = await params;
  const contexto = await requireContext();
  const projeto = await carregarProjeto(projetoId, contexto.organizationId);

  return { title: projeto?.name ?? "Projeto" };
}

export default async function ProjetoPage({ params }: PageProps) {
  const { projetoId } = await params;
  const contexto = await requireContext();

  const projeto = await carregarProjeto(projetoId, contexto.organizationId);
  if (!projeto) notFound();

  const podeVersionar = can(contexto.role, "orcamento", "versionar");
  const podeAprovar = can(contexto.role, "orcamento", "aprovar");

  return (
    <>
      <div className="px-6 pt-4">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 text-muted-foreground"
          nativeButton={false}
          render={<Link href="/projetos" />}
        >
          <ArrowLeft className="size-4" />
          Projetos
        </Button>
      </div>

      <PageHeader
        titulo={projeto.name}
        descricao={[
          projeto.client,
          projeto.city ? `${projeto.city}/${projeto.uf ?? ""}` : null,
          projeto.code,
        ]
          .filter(Boolean)
          .join(" · ")}
      />

      <div className="space-y-3 p-6">
        <h2 className="text-sm font-medium text-muted-foreground">
          Versões do orçamento
        </h2>

        <ul className="divide-y rounded-lg border">
          {projeto.orcamentos.map((orcamento) => (
            <li
              key={orcamento.id}
              className="flex items-center gap-4 px-4 py-3 transition hover:bg-accent/40"
            >
              <Link
                href={rotaOrcamento(orcamento.id)}
                className="flex min-w-0 flex-1 items-center gap-4"
              >
                <span className="num shrink-0 rounded bg-muted px-2 py-1 text-xs font-medium">
                  v{orcamento.version}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {orcamento.name}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {orcamento.itens} {orcamento.itens === 1 ? "linha" : "linhas"} ·
                    atualizado em {formatarData(orcamento.atualizadoEm)}
                  </span>
                </span>

                <Badge variant="outline" className="shrink-0">
                  {ROTULO_STATUS[orcamento.status]}
                </Badge>

                <span className="num w-36 shrink-0 text-right text-sm font-medium">
                  {formatarMoeda(orcamento.totalWithBdi)}
                </span>
              </Link>

              <BudgetActions
                budgetId={orcamento.id}
                status={orcamento.status}
                podeVersionar={podeVersionar}
                podeAprovar={podeAprovar}
              />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
