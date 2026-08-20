"use client";

import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import type { BudgetDTO, BudgetNodeDTO } from "@orcaeng/backend/budget/types";
import { computeBudgetTotals, type NodeTotals } from "@orcaeng/backend/calc";
import {
  createColumnHelper,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ChevronRight, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  atualizarNoAction,
  removerNoAction,
} from "@/app/(app)/orcamentos/[orcamentoId]/actions";
import { NumericCell } from "@/components/budget/numeric-cell";
import { StatusSelect, type ReviewStatus } from "@/components/budget/status-badge";
import {
  achatarArvore,
  configDeCalculo,
  idsDeGrupos,
  paraCalcNode,
  type LinhaArvore,
} from "@/components/budget/tree-model";
import { Button } from "@/components/ui/button";
import { formatarMoeda, formatarPercentual, formatarQuantidade } from "@/lib/format";
import { cn } from "@/lib/utils";

const ALTURA_LINHA = 40;
/** Linhas renderizadas fora da area visivel, para o scroll nao piscar. */
const OVERSCAN = 12;

const features = tableFeatures({
  columnMeta: {} as { largura: string; alinhamento?: "right" | "center" },
});

interface ContextoLinha {
  linha: LinhaArvore;
  total: NodeTotals | undefined;
}

interface BudgetTreeProps {
  orcamento: BudgetDTO;
  podeEditar: boolean;
  filtro?: (no: BudgetNodeDTO) => boolean;
  /** Notifica a barra de totais a cada recalculo local. */
  onTotaisChange?: (totais: { direto: string; comBdi: string }) => void;
  onNosChange?: (nos: BudgetNodeDTO[]) => void;
}

/**
 * Arvore do orcamento.
 *
 * Tres decisoes que definem o comportamento da tela:
 *
 * 1. O recalculo e LOCAL e sincrono. Ao editar uma quantidade, o mesmo motor
 *    que roda no servidor recalcula a arvore inteira no navegador e o total
 *    geral muda na hora. O servidor confirma depois; se recusar, a edicao
 *    volta atras. Esperar o servidor a cada tecla tornaria a digitacao de uma
 *    planilha inteira insuportavel.
 *
 * 2. As linhas sao virtualizadas. Orcamento real passa de mil itens, e
 *    renderizar tudo trava a rolagem.
 *
 * 3. Colunas vem do TanStack Table, mas o corpo e feito com grid CSS em vez de
 *    <table>: linha absoluta dentro de <tbody> nao alinha de forma confiavel
 *    entre navegadores.
 */
export function BudgetTree({
  orcamento,
  podeEditar,
  filtro,
  onTotaisChange,
  onNosChange,
}: BudgetTreeProps) {
  const [nos, setNos] = useState<BudgetNodeDTO[]>(orcamento.nodes);
  const [expandidos, setExpandidos] = useState<Set<string>>(() =>
    idsDeGrupos(orcamento.nodes),
  );
  const [, iniciarTransicao] = useTransition();

  const config = useMemo(() => configDeCalculo(orcamento), [orcamento]);

  const totais = useMemo(() => {
    try {
      return computeBudgetTotals(nos.map(paraCalcNode), config);
    } catch {
      // Arvore inconsistente (o servidor recusaria a edicao de qualquer forma).
      return null;
    }
  }, [nos, config]);

  const linhas = useMemo(
    () => achatarArvore(nos, expandidos, filtro),
    [nos, expandidos, filtro],
  );

  const notificar = useCallback(
    (proximos: BudgetNodeDTO[]) => {
      onNosChange?.(proximos);
      try {
        const recalculado = computeBudgetTotals(proximos.map(paraCalcNode), config);
        onTotaisChange?.({
          direto: recalculado.totalDirectCost,
          comBdi: recalculado.totalWithBdi,
        });
      } catch {
        /* mantem o total anterior */
      }
    },
    [config, onNosChange, onTotaisChange],
  );

  /**
   * Edicao otimista: aplica local, envia, e desfaz se o servidor recusar.
   * Guardamos o valor anterior aqui em vez de refazer fetch — reverter para o
   * estado exato evita que a tela pisque com dados de outra linha.
   */
  const aplicarEdicao = useCallback(
    (nodeId: string, mudanca: Partial<BudgetNodeDTO>, envio: () => Promise<{ ok: boolean; erro?: string }>) => {
      let anterior: BudgetNodeDTO | undefined;

      setNos((atuais) => {
        const proximos = atuais.map((no) => {
          if (no.id !== nodeId) return no;
          anterior = no;
          return { ...no, ...mudanca };
        });
        notificar(proximos);
        return proximos;
      });

      iniciarTransicao(async () => {
        const resposta = await envio();
        if (resposta.ok) return;

        setNos((atuais) => {
          const proximos = atuais.map((no) =>
            no.id === nodeId && anterior ? anterior : no,
          );
          notificar(proximos);
          return proximos;
        });
        toast.error(resposta.erro ?? "Não foi possível salvar a alteração.");
      });
    },
    [notificar],
  );

  const editarQuantidade = useCallback(
    (nodeId: string, valor: string) =>
      aplicarEdicao(nodeId, { quantity: valor }, () =>
        atualizarNoAction({ nodeId, quantity: valor }),
      ),
    [aplicarEdicao],
  );

  const editarCusto = useCallback(
    (nodeId: string, valor: string) =>
      aplicarEdicao(nodeId, { unitCost: valor }, () =>
        atualizarNoAction({ nodeId, unitCost: valor }),
      ),
    [aplicarEdicao],
  );

  const editarStatus = useCallback(
    (nodeId: string, status: ReviewStatus) =>
      aplicarEdicao(nodeId, { reviewStatus: status }, () =>
        atualizarNoAction({ nodeId, reviewStatus: status }),
      ),
    [aplicarEdicao],
  );

  const remover = useCallback(
    (no: BudgetNodeDTO) => {
      const descendentes = nos.filter((outro) => outro.path.startsWith(`${no.path}.`));
      const aviso =
        descendentes.length > 0
          ? `Excluir "${no.description}" e os ${descendentes.length} itens dentro dela?`
          : `Excluir "${no.description}"?`;

      if (!window.confirm(aviso)) return;

      const removidos = new Set([no.id, ...descendentes.map((d) => d.id)]);
      const anteriores = nos;

      setNos((atuais) => {
        const proximos = atuais.filter((item) => !removidos.has(item.id));
        notificar(proximos);
        return proximos;
      });

      iniciarTransicao(async () => {
        const resposta = await removerNoAction({ nodeId: no.id });
        if (resposta.ok) return;

        setNos(anteriores);
        notificar(anteriores);
        toast.error(resposta.erro ?? "Não foi possível excluir.");
      });
    },
    [nos, notificar],
  );

  const alternar = useCallback((nodeId: string) => {
    setExpandidos((atuais) => {
      const proximos = new Set(atuais);
      if (!proximos.delete(nodeId)) proximos.add(nodeId);
      return proximos;
    });
  }, []);

  const colunas = useMemo(
    () =>
      criarColunas({
        podeEditar,
        alternar,
        editarQuantidade,
        editarCusto,
        editarStatus,
        remover,
      }),
    [podeEditar, alternar, editarQuantidade, editarCusto, editarStatus, remover],
  );

  const dados = useMemo<ContextoLinha[]>(
    () => linhas.map((linha) => ({ linha, total: totais?.nodes.get(linha.no.id) })),
    [linhas, totais],
  );

  const table = useTable({
    features,
    columns: colunas,
    data: dados,
    getRowId: (linha) => linha.linha.no.id,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: dados.length,
    getScrollElement: () => containerRef.current,
    estimateSize: () => ALTURA_LINHA,
    overscan: OVERSCAN,
  });

  const gridTemplate = colunas
    .map((coluna) => coluna.meta?.largura ?? "1fr")
    .join(" ");

  const linhasVirtuais = virtualizer.getVirtualItems();
  const linhasTabela = table.getRowModel().rows;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="row"
        style={{ gridTemplateColumns: gridTemplate }}
        className="sticky top-0 z-10 grid border-b bg-muted/40 text-xs font-medium text-muted-foreground"
      >
        {table.getHeaderGroups()[0]?.headers.map((header) => (
          <div
            key={header.id}
            role="columnheader"
            className={cn(
              "flex h-9 items-center px-3",
              header.column.columnDef.meta?.alinhamento === "right" && "justify-end",
              header.column.columnDef.meta?.alinhamento === "center" && "justify-center",
            )}
          >
            <table.FlexRender header={header} />
          </div>
        ))}
      </div>

      <div ref={containerRef} className="min-h-0 flex-1 overflow-auto">
        {dados.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Nenhum item corresponde ao filtro.
          </p>
        ) : (
          <div
            style={{ height: virtualizer.getTotalSize() }}
            className="relative w-full"
          >
            {linhasVirtuais.map((virtual) => {
              const row = linhasTabela[virtual.index];
              if (!row) return null;

              const { linha } = row.original;

              return (
                <div
                  key={row.id}
                  role="row"
                  data-contexto={linha.contexto || undefined}
                  style={{
                    gridTemplateColumns: gridTemplate,
                    height: ALTURA_LINHA,
                    transform: `translateY(${virtual.start}px)`,
                  }}
                  className={cn(
                    "absolute top-0 left-0 grid w-full items-center border-b border-border/60",
                    linha.no.kind === "GROUP"
                      ? "bg-muted/30 font-medium"
                      : "hover:bg-accent/40",
                    linha.contexto && "text-muted-foreground",
                  )}
                >
                  {row.getAllCells().map((cell) => (
                    <div
                      key={cell.id}
                      role="cell"
                      className={cn(
                        "flex h-full min-w-0 items-center",
                        cell.column.columnDef.meta?.alinhamento === "center" &&
                          "justify-center",
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface FabricaDeColunas {
  podeEditar: boolean;
  alternar: (nodeId: string) => void;
  editarQuantidade: (nodeId: string, valor: string) => void;
  editarCusto: (nodeId: string, valor: string) => void;
  editarStatus: (nodeId: string, status: ReviewStatus) => void;
  remover: (no: BudgetNodeDTO) => void;
}

function criarColunas(
  acoes: FabricaDeColunas,
): Array<ColumnDef<typeof features, ContextoLinha, unknown>> {
  const helper = createColumnHelper<typeof features, ContextoLinha>();

  return [
    helper.display({
      id: "descricao",
      header: "Item",
      meta: { largura: "minmax(320px, 1fr)" },
      cell: ({ row }) => {
        const { linha } = row.original;
        const { no } = linha;

        return (
          <div
            className="flex min-w-0 items-center gap-1.5 pr-3"
            style={{ paddingLeft: `${12 + linha.nivel * 18}px` }}
          >
            {linha.temFilhos ? (
              <button
                type="button"
                onClick={() => acoes.alternar(no.id)}
                aria-label={linha.expandido ? "Recolher etapa" : "Expandir etapa"}
                aria-expanded={linha.expandido}
                className="rounded-sm p-0.5 hover:bg-accent"
              >
                <ChevronRight
                  className={cn(
                    "size-3.5 transition-transform",
                    linha.expandido && "rotate-90",
                  )}
                />
              </button>
            ) : (
              <span className="w-[18px]" aria-hidden />
            )}

            {no.code ? (
              <span className="num shrink-0 text-xs text-muted-foreground">{no.code}</span>
            ) : null}

            <span className="truncate text-sm" title={no.description}>
              {no.description}
            </span>

            {no.compositionCode ? (
              <span
                className="num shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                title={`Composição ${no.baseSlug?.toUpperCase() ?? ""} ${no.compositionCode}`}
              >
                {no.compositionCode}
              </span>
            ) : null}
          </div>
        );
      },
    }),

    helper.display({
      id: "unidade",
      header: "Un.",
      meta: { largura: "72px", alinhamento: "center" },
      cell: ({ row }) => (
        <span className="num-sans text-xs text-muted-foreground">
          {row.original.linha.no.unit ?? ""}
        </span>
      ),
    }),

    helper.display({
      id: "quantidade",
      header: "Quantidade",
      meta: { largura: "128px", alinhamento: "right" },
      cell: ({ row }) => {
        const { no } = row.original.linha;
        if (no.kind === "GROUP") return null;

        return (
          <NumericCell
            valor={no.quantity}
            formatar={formatarQuantidade}
            onCommit={(valor) => acoes.editarQuantidade(no.id, valor)}
            disabled={!acoes.podeEditar}
            ariaLabel={`Quantidade de ${no.description}`}
          />
        );
      },
    }),

    helper.display({
      id: "custoUnitario",
      header: "Custo unitário",
      meta: { largura: "148px", alinhamento: "right" },
      cell: ({ row }) => {
        const { no } = row.original.linha;
        if (no.kind === "GROUP") return null;

        return (
          <NumericCell
            valor={no.unitCost}
            formatar={formatarMoeda}
            onCommit={(valor) => acoes.editarCusto(no.id, valor)}
            disabled={!acoes.podeEditar}
            ariaLabel={`Custo unitário de ${no.description}`}
          />
        );
      },
    }),

    helper.display({
      id: "total",
      header: "Total",
      meta: { largura: "156px", alinhamento: "right" },
      cell: ({ row }) => (
        <span className="num w-full px-3 text-right text-sm">
          {formatarMoeda(row.original.total?.directTotal ?? null)}
        </span>
      ),
    }),

    helper.display({
      id: "participacao",
      header: "%",
      meta: { largura: "88px", alinhamento: "right" },
      cell: ({ row }) => (
        <span className="num w-full px-3 text-right text-xs text-muted-foreground">
          {formatarPercentual(row.original.total?.sharePercent ?? null)}
        </span>
      ),
    }),

    helper.display({
      id: "status",
      header: "Situação",
      meta: { largura: "136px" },
      cell: ({ row }) => {
        const { no } = row.original.linha;
        if (no.kind === "GROUP") return null;

        return (
          <div className="px-3">
            <StatusSelect
              status={no.reviewStatus}
              onChange={(status) => acoes.editarStatus(no.id, status)}
              disabled={!acoes.podeEditar}
            />
          </div>
        );
      },
    }),

    helper.display({
      id: "acoes",
      header: "",
      meta: { largura: "48px", alinhamento: "center" },
      cell: ({ row }) => {
        if (!acoes.podeEditar) return null;
        const { no } = row.original.linha;

        return (
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-destructive"
            aria-label={`Excluir ${no.description}`}
            onClick={() => acoes.remover(no)}
          >
            <Trash2 className="size-3.5" />
          </Button>
        );
      },
    }),
  ];
}
