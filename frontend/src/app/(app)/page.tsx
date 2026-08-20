import type { Metadata } from "next";
import Link from "next/link";
import {
  carregarResumo,
  listarOrcamentosRecentes,
} from "@orcaeng/backend/budget";
import {
  ArrowRight,
  Database,
  FileSpreadsheet,
  FolderKanban,
  TriangleAlert,
  Wallet,
} from "lucide-react";

import { PageHeader } from "@/components/app-shell/page-header";
import { NovoProjetoDialog } from "@/components/projetos/novo-projeto-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatarData, formatarMoeda } from "@/lib/format";
import { rotaOrcamento } from "@/lib/routes";
import { requireContext } from "@/lib/session";

export const metadata: Metadata = { title: "Painel" };

const ROTULO_STATUS = {
  RASCUNHO: "Rascunho",
  EM_REVISAO: "Em revisão",
  APROVADO: "Aprovado",
  ARQUIVADO: "Arquivado",
} as const;

export default async function PainelPage() {
  const contexto = await requireContext();

  const [resumo, recentes] = await Promise.all([
    carregarResumo(contexto.organizationId),
    listarOrcamentosRecentes(contexto.organizationId),
  ]);

  const semDados = resumo.projetos === 0;

  return (
    <>
      <PageHeader
        titulo="Painel"
        descricao="Onde cada orçamento parou e o que ainda precisa de conferência."
        acoes={<NovoProjetoDialog />}
      />

      <div className="space-y-6 p-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Indicador
            titulo="Valor em orçamento"
            valor={formatarMoeda(resumo.valorEmOrcamento)}
            detalhe={`${resumo.orcamentos} ${resumo.orcamentos === 1 ? "orçamento" : "orçamentos"}`}
            icone={Wallet}
          />
          <Indicador
            titulo="Projetos"
            valor={String(resumo.projetos)}
            detalhe="Ativos na organização"
            icone={FolderKanban}
          />
          <Indicador
            titulo="Itens pendentes"
            valor={String(resumo.itensPendentes)}
            detalhe="Aguardando conferência"
            icone={FileSpreadsheet}
          />
          <Indicador
            titulo="Divergências"
            valor={String(resumo.itensDivergentes)}
            detalhe="Precisam de correção"
            icone={TriangleAlert}
            alerta={resumo.itensDivergentes > 0}
          />
        </div>

        {semDados ? (
          <PrimeirosPassos temBase={resumo.basesImportadas.length > 0} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Orçamentos recentes</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  nativeButton={false}
                  render={<Link href="/projetos" />}
                >
                  Ver projetos
                  <ArrowRight className="size-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-1">
                {recentes.map((orcamento) => (
                  <Link
                    key={orcamento.id}
                    href={rotaOrcamento(orcamento.id)}
                    className="flex items-center gap-4 rounded-md px-3 py-2.5 transition hover:bg-accent/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {orcamento.projeto.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {orcamento.name} · v{orcamento.version}
                        {orcamento.projeto.client ? ` · ${orcamento.projeto.client}` : ""}
                        {" · "}
                        {formatarData(orcamento.atualizadoEm)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {orcamento.divergentes > 0 ? (
                        <span className="num-sans rounded-full bg-status-diverging-soft px-2 py-0.5 text-xs font-medium text-status-diverging">
                          {orcamento.divergentes}
                        </span>
                      ) : null}
                      {orcamento.pendentes > 0 ? (
                        <span className="num-sans rounded-full bg-status-pending-soft px-2 py-0.5 text-xs font-medium text-status-pending">
                          {orcamento.pendentes}
                        </span>
                      ) : null}
                      <Badge variant="outline">{ROTULO_STATUS[orcamento.status]}</Badge>
                      <span className="num w-32 text-right text-sm">
                        {formatarMoeda(orcamento.totalWithBdi)}
                      </span>
                    </div>
                  </Link>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Bases de preço</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {resumo.basesImportadas.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma base importada. Rode{" "}
                    <code className="rounded bg-muted px-1">npm run import:sinapi</code>{" "}
                    para trazer a planilha oficial.
                  </p>
                ) : (
                  resumo.basesImportadas.map((base) => (
                    <div
                      key={`${base.slug}-${base.uf}-${base.referencia}-${base.desonerado}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">
                          {base.slug.toUpperCase()} {base.uf}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {base.referencia} ·{" "}
                          {base.desonerado ? "desonerado" : "não desonerado"}
                        </p>
                      </div>
                      <span className="num shrink-0 text-xs text-muted-foreground">
                        {base.itens.toLocaleString("pt-BR")} itens
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

interface IndicadorProps {
  titulo: string;
  valor: string;
  detalhe: string;
  icone: typeof Wallet;
  alerta?: boolean;
}

function Indicador({ titulo, valor, detalhe, icone: Icone, alerta }: IndicadorProps) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 pt-6">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">{titulo}</p>
          <p className="num truncate text-2xl font-semibold tracking-tight">{valor}</p>
          <p className="text-xs text-muted-foreground">{detalhe}</p>
        </div>
        <Icone
          className={
            alerta ? "size-5 text-status-diverging" : "size-5 text-muted-foreground"
          }
        />
      </CardContent>
    </Card>
  );
}

/** Onboarding: sem projeto, o painel vazio nao diz o que fazer em seguida. */
function PrimeirosPassos({ temBase }: { temBase: boolean }) {
  const passos = [
    {
      titulo: "Importe uma base de preços",
      texto:
        "A planilha do SINAPI entra por linha de comando: npm run import:sinapi -- --file caminho.xlsx --tipo composicoes --uf MG --ref 2026-01",
      pronto: temBase,
      icone: Database,
    },
    {
      titulo: "Crie o primeiro projeto",
      texto: "Cada projeto já nasce com a versão 1 do orçamento pronta para receber itens.",
      pronto: false,
      icone: FolderKanban,
    },
    {
      titulo: "Monte o orçamento",
      texto:
        "Adicione etapas, puxe composições da base e acompanhe o total com BDI mudando a cada edição.",
      pronto: false,
      icone: FileSpreadsheet,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comece por aqui</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        {passos.map((passo, indice) => (
          <div key={passo.titulo} className="flex gap-4">
            <div
              className={
                passo.pronto
                  ? "num-sans flex size-8 shrink-0 items-center justify-center rounded-full bg-status-approved-soft text-sm font-medium text-status-approved"
                  : "num-sans flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground"
              }
            >
              {indice + 1}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">{passo.titulo}</p>
              <p className="text-sm text-muted-foreground">{passo.texto}</p>
            </div>
          </div>
        ))}

        <NovoProjetoDialog />
      </CardContent>
    </Card>
  );
}
