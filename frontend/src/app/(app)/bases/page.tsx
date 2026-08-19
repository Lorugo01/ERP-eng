import type { Metadata } from "next";
import { listarPublicacoes } from "@orcaeng/backend/bases";
import { Database } from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { Badge } from "@/components/ui/badge";
import { formatarData } from "@/lib/format";

export const metadata: Metadata = { title: "Bases oficiais" };

export default async function BasesPage() {
  const publicacoes = await listarPublicacoes();

  return (
    <>
      <PageHeader
        titulo="Bases oficiais"
        descricao="Publicações mensais importadas por UF e regime de desoneração."
      />

      <div className="p-6">
        {publicacoes.length === 0 ? (
          <div className="space-y-4 rounded-lg border border-dashed p-8 text-center">
            <Database className="mx-auto size-8 text-muted-foreground" />
            <div className="space-y-1">
              <p className="font-medium">Nenhuma base importada</p>
              <p className="mx-auto max-w-lg text-sm text-muted-foreground">
                Baixe a planilha do SINAPI no site da Caixa e importe pelo terminal. A
                importação é incremental: rodar de novo o mesmo arquivo não duplica nada.
              </p>
            </div>
            <pre className="mx-auto w-fit rounded-md bg-muted px-4 py-3 text-left text-xs">
              {`npm run import:sinapi -- \\
  --file ./data/SINAPI_Composicoes_MG_012026.xlsx \\
  --tipo composicoes --uf MG --ref 2026-01 --desonerado false`}
            </pre>
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {publicacoes.map((publicacao) => (
              <li
                key={publicacao.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {publicacao.baseNome}{" "}
                    <span className="num text-muted-foreground">{publicacao.uf}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Importado em {formatarData(publicacao.importadoEm)}
                  </p>
                </div>

                <Badge variant={publicacao.desonerado ? "secondary" : "outline"}>
                  {publicacao.desonerado ? "Desonerado" : "Não desonerado"}
                </Badge>

                <span className="num w-20 text-right text-sm">
                  {publicacao.referencia}
                </span>

                <span className="num w-28 text-right text-sm text-muted-foreground">
                  {publicacao.itens.toLocaleString("pt-BR")} itens
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
