import type { Metadata } from "next";
import Link from "next/link";
import { listarProjetos } from "@orcaeng/backend/budget";
import { FolderKanban } from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { NovoProjetoDialog } from "@/components/projetos/novo-projeto-dialog";
import { Badge } from "@/components/ui/badge";
import { formatarData, formatarMoeda } from "@/lib/format";
import { rotaProjeto } from "@/lib/routes";
import { requireContext } from "@/lib/session";

export const metadata: Metadata = { title: "Projetos" };

const ROTULO_STATUS_ORCAMENTO = {
  RASCUNHO: "Rascunho",
  EM_REVISAO: "Em revisão",
  APROVADO: "Aprovado",
  ARQUIVADO: "Arquivado",
} as const;

export default async function ProjetosPage() {
  const contexto = await requireContext();
  const projetos = await listarProjetos(contexto.organizationId);

  return (
    <>
      <PageHeader
        titulo="Projetos"
        descricao="Cada projeto guarda o histórico de versões do seu orçamento."
        acoes={<NovoProjetoDialog />}
      />

      <div className="p-6">
        {projetos.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
            <FolderKanban className="size-8 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">Nenhum projeto ainda</p>
              <p className="text-sm text-muted-foreground">
                Crie o primeiro para começar a montar o orçamento.
              </p>
            </div>
            <NovoProjetoDialog rotulo="Criar projeto" />
          </div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {projetos.map((projeto) => (
              <li key={projeto.id}>
                <Link
                  href={rotaProjeto(projeto.id)}
                  className="flex h-full flex-col gap-3 rounded-lg border p-4 transition hover:border-foreground/20 hover:bg-accent/40"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">{projeto.name}</p>
                      {projeto.code ? (
                        <span className="num shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {projeto.code}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {projeto.client ?? "Sem cliente definido"}
                      {projeto.city ? ` · ${projeto.city}/${projeto.uf ?? ""}` : ""}
                    </p>
                  </div>

                  <div className="mt-auto space-y-2">
                    {projeto.ultimoOrcamento ? (
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline">
                          {ROTULO_STATUS_ORCAMENTO[projeto.ultimoOrcamento.status]} · v
                          {projeto.ultimoOrcamento.version}
                        </Badge>
                        <span className="num text-sm font-medium">
                          {formatarMoeda(projeto.ultimoOrcamento.totalWithBdi)}
                        </span>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">Sem orçamento</p>
                    )}

                    <p className="text-xs text-muted-foreground">
                      {projeto.orcamentos}{" "}
                      {projeto.orcamentos === 1 ? "versão" : "versões"} · atualizado em{" "}
                      {formatarData(projeto.updatedAt)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
