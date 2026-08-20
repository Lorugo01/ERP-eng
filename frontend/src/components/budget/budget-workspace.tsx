"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { BudgetDTO, BudgetNodeDTO } from "@orcaeng/backend/budget/types";
import { construirFiltro } from "@orcaeng/backend/budget/filter";
import type { FiltroSalvoDTO } from "@orcaeng/backend/filters/types";
import { Plus } from "lucide-react";
import { parseAsString, useQueryState } from "nuqs";

import { lembrarFiltroAction } from "@/app/(app)/orcamentos/[orcamentoId]/filter-actions";
import { AddNodeDialog } from "@/components/budget/add-node-dialog";
import { BudgetTree } from "@/components/budget/budget-tree";
import { FilterBar } from "@/components/budget/filter-bar";
import { STATUS_CONFIG } from "@/components/budget/status-badge";
import { contarStatus } from "@/components/budget/tree-model";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatarMoeda, formatarPercentual } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BudgetWorkspaceProps {
  orcamento: BudgetDTO;
  podeEditar: boolean;
  /** Ultimo filtro que este usuario aplicou neste orcamento. */
  filtroLembrado: string;
  filtrosSalvos: FiltroSalvoDTO[];
}

const ROTULO_STATUS_ORCAMENTO: Record<BudgetDTO["status"], string> = {
  RASCUNHO: "Rascunho",
  EM_REVISAO: "Em revisão",
  APROVADO: "Aprovado",
  ARQUIVADO: "Arquivado",
};

const STATUS_VISIVEIS = ["PENDENTE", "APROVADO", "DIVERGENTE"] as const;

export function BudgetWorkspace({
  orcamento,
  podeEditar,
  filtroLembrado,
  filtrosSalvos: filtrosIniciais,
}: BudgetWorkspaceProps) {
  const router = useRouter();

  // A URL manda: link com filtro pode ser colado no chat da obra e abre a mesma
  // visao para o colega. A memoria so entra quando a URL vem limpa.
  const [consulta, setConsulta] = useQueryState(
    "filtro",
    parseAsString.withDefault(filtroLembrado).withOptions({ history: "replace" }),
  );

  const [dialogoAberto, setDialogoAberto] = useState(false);
  const [nos, setNos] = useState<BudgetNodeDTO[]>(orcamento.nodes);
  const [filtrosSalvos, setFiltrosSalvos] = useState(filtrosIniciais);
  const [totais, setTotais] = useState({
    direto: orcamento.totalDirectCost,
    comBdi: orcamento.totalWithBdi,
  });

  const filtro = useMemo(() => construirFiltro(consulta, nos), [consulta, nos]);
  const grupos = useMemo(() => nos.filter((no) => no.kind === "GROUP"), [nos]);
  const contagem = useMemo(() => contarStatus(nos), [nos]);

  const encontrados = useMemo(
    () => (filtro.predicado ? nos.filter(filtro.predicado).length : nos.length),
    [filtro, nos],
  );

  // Gravar a cada tecla encheria o banco de escrita inutil.
  const consultaEstavel = useDebouncedValue(consulta, 800);

  useEffect(() => {
    void lembrarFiltroAction({
      budgetId: orcamento.id,
      projectId: orcamento.project.id,
      consulta: consultaEstavel,
    });
  }, [consultaEstavel, orcamento.id, orcamento.project.id]);

  const aoInserir = useCallback(() => router.refresh(), [router]);

  /** Clique no contador liga/desliga o token de status correspondente. */
  const alternarStatus = useCallback(
    (status: (typeof STATUS_VISIVEIS)[number]) => {
      const token = `status:${status.toLowerCase()}`;
      const jaAtivo = consulta.includes(token);

      void setConsulta(
        jaAtivo
          ? consulta.replace(token, "").replace(/\s{2,}/g, " ").trim()
          : `${consulta} ${token}`.trim(),
      );
    },
    [consulta, setConsulta],
  );

  return (
    <div className="flex h-[calc(100svh-3.5rem)] flex-col">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b px-6 py-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold tracking-tight">
              {orcamento.project.name}
            </h1>
            <Badge variant="secondary">v{orcamento.version}</Badge>
            <Badge variant="outline">{ROTULO_STATUS_ORCAMENTO[orcamento.status]}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            {orcamento.name}
            {orcamento.project.client ? ` · ${orcamento.project.client}` : ""}
            {orcamento.project.city
              ? ` · ${orcamento.project.city}/${orcamento.project.uf ?? ""}`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {podeEditar ? (
            <Button size="sm" onClick={() => setDialogoAberto(true)}>
              <Plus className="size-4" />
              Adicionar
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">Somente leitura</span>
          )}
        </div>
      </header>

      <div className="space-y-3 border-b px-6 py-3">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
          <Totalizador rotulo="Custo direto" valor={formatarMoeda(totais.direto)} />
          <Totalizador
            rotulo={`BDI ${formatarPercentual(orcamento.bdiPercent)}`}
            valor={formatarMoeda(String(Number(totais.comBdi) - Number(totais.direto)))}
            discreto
          />
          <Totalizador
            rotulo="Total com BDI"
            valor={formatarMoeda(totais.comBdi)}
            destaque
          />

          <div className="ml-auto flex items-center gap-2">
            {STATUS_VISIVEIS.map((status) => {
              const config = STATUS_CONFIG[status];
              const quantidade = contagem[status];
              if (quantidade === 0) return null;

              const ativo = consulta.includes(`status:${status.toLowerCase()}`);

              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => alternarStatus(status)}
                  aria-pressed={ativo}
                  title={`${config.descricao} — clique para filtrar`}
                  className={cn(
                    "num-sans rounded-full px-2 py-0.5 text-xs font-medium transition",
                    config.classe,
                    ativo ? "ring-2 ring-ring ring-offset-1" : "opacity-80 hover:opacity-100",
                  )}
                >
                  {quantidade} {config.rotulo.toLowerCase()}
                </button>
              );
            })}
          </div>
        </div>

        <FilterBar
          consulta={consulta}
          onConsultaChange={(valor) => void setConsulta(valor)}
          filtro={filtro}
          nos={nos}
          projectId={orcamento.project.id}
          filtrosSalvos={filtrosSalvos}
          onFiltrosSalvosChange={setFiltrosSalvos}
          encontrados={encontrados}
        />
      </div>

      <BudgetTree
        orcamento={orcamento}
        podeEditar={podeEditar}
        filtro={filtro.predicado}
        onTotaisChange={setTotais}
        onNosChange={setNos}
      />

      {podeEditar ? (
        <AddNodeDialog
          budgetId={orcamento.id}
          grupos={grupos}
          aberto={dialogoAberto}
          onOpenChange={setDialogoAberto}
          onInserido={aoInserir}
        />
      ) : null}
    </div>
  );
}

function Totalizador({
  rotulo,
  valor,
  destaque,
  discreto,
}: {
  rotulo: string;
  valor: string;
  destaque?: boolean;
  discreto?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p
        className={cn(
          "num tabular-nums",
          destaque ? "text-lg font-semibold" : "text-sm",
          discreto && "text-muted-foreground",
        )}
      >
        {valor}
      </p>
    </div>
  );
}
