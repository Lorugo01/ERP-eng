"use client";

import { useEffect, useMemo, useState } from "react";
import type { BudgetNodeDTO } from "@orcaeng/backend/budget/types";
import Decimal from "decimal.js";
import { Check, Loader2, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { inserirNoAction } from "@/app/(app)/orcamentos/[orcamentoId]/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  buscarCatalogo,
  CATALOGO_VAZIO,
  type RespostaCatalogo,
  type ResultadoCatalogo,
} from "@/lib/catalog";
import { formatarMoeda, formatarQuantidade, parseNumeroDigitado } from "@/lib/format";
import { cn } from "@/lib/utils";

interface AddNodeDialogProps {
  budgetId: string;
  grupos: BudgetNodeDTO[];
  aberto: boolean;
  onOpenChange: (aberto: boolean) => void;
  /** Chamado apos inserir, para a tela recarregar os nos do servidor. */
  onInserido: () => void;
}

function formatarReferencia(item: ResultadoCatalogo): string | null {
  if (!item.priceReference) return null;
  const match = /^(\d{4})-(\d{2})$/.exec(item.priceReference);
  return match ? `${match[2]}/${match[1]}` : item.priceReference;
}

function rotuloEncargos(item: ResultadoCatalogo): string | null {
  if (item.desonerado === true) return "desonerado";
  if (item.desonerado === false) return "não desonerado";
  return null;
}

function estimarTotalNaBase(
  quantidade: string,
  unitPrice: number | null,
): string | null {
  const qtd = parseNumeroDigitado(quantidade);
  if (!qtd || unitPrice === null) return null;
  try {
    return new Decimal(qtd).times(unitPrice).toFixed(2);
  } catch {
    return null;
  }
}

/**
 * Inclusao de etapa ou item.
 *
 * A aba "Da base" e o caminho principal: escolher uma composicao oficial traz
 * unidade e custo unitario ja calculados com os encargos do orcamento, o que
 * evita o erro classico de digitar o preco errado. A aba "Manual" cobre o
 * servico que nao existe em base nenhuma.
 */
export function AddNodeDialog({
  budgetId,
  grupos,
  aberto,
  onOpenChange,
  onInserido,
}: AddNodeDialogProps) {
  const [paiId, setPaiId] = useState<string>(grupos[0]?.id ?? "__raiz__");
  const [enviando, setEnviando] = useState(false);

  const [consulta, setConsulta] = useState("");
  const consultaAtrasada = useDebouncedValue(consulta, 250);
  const [resposta, setResposta] = useState<{
    consulta: string;
    dados: RespostaCatalogo;
    erro: string | null;
  } | null>(null);
  const [selecionado, setSelecionado] = useState<ResultadoCatalogo | null>(null);
  const [quantidade, setQuantidade] = useState("1");

  const [descricaoManual, setDescricaoManual] = useState("");
  const [unidadeManual, setUnidadeManual] = useState("");
  const [quantidadeManual, setQuantidadeManual] = useState("1");

  const [descricaoEtapa, setDescricaoEtapa] = useState("");

  useEffect(() => {
    if (!aberto) return;

    const controlador = new AbortController();

    buscarCatalogo(consultaAtrasada, {
      tipo: "composicao",
      porPagina: 40,
      signal: controlador.signal,
    })
      .then((dados) =>
        setResposta({
          consulta: consultaAtrasada,
          dados,
          erro: null,
        }),
      )
      .catch((erro: unknown) => {
        if (controlador.signal.aborted) return;
        setResposta({
          consulta: consultaAtrasada,
          dados: CATALOGO_VAZIO,
          erro: erro instanceof Error ? erro.message : "Falha na busca.",
        });
      });

    return () => controlador.abort();
  }, [consultaAtrasada, aberto]);

  const buscando = resposta?.consulta !== consultaAtrasada;
  const dados = resposta?.dados ?? CATALOGO_VAZIO;
  const resultados = dados.resultados;
  const erroBusca = resposta?.erro ?? null;

  useEffect(() => {
    if (!selecionado) return;
    if (!resultados.some((item) => item.id === selecionado.id)) {
      setSelecionado(null);
    }
  }, [resultados, selecionado]);

  const opcoesDePai = useMemo(
    () =>
      [{ id: "__raiz__", rotulo: "Raiz do orçamento" }].concat(
        grupos.map((grupo) => ({
          id: grupo.id,
          rotulo: `${"· ".repeat(Math.max(0, grupo.depth))}${grupo.code ? `${grupo.code} ` : ""}${grupo.description}`,
        })),
      ),
    [grupos],
  );

  const totalEstimado = selecionado
    ? estimarTotalNaBase(quantidade, selecionado.unitPrice)
    : null;

  async function inserir(dadosInsercao: {
    kind: "GROUP" | "ITEM";
    description: string;
    unit?: string | null;
    quantity?: string | null;
    compositionId?: string | null;
  }) {
    setEnviando(true);

    const resultado = await inserirNoAction({
      budgetId,
      parentId: paiId === "__raiz__" ? null : paiId,
      ...dadosInsercao,
    });

    setEnviando(false);

    if (!resultado.ok) {
      toast.error(resultado.erro ?? "Não foi possível inserir.");
      return;
    }

    toast.success(
      dadosInsercao.kind === "GROUP" ? "Etapa criada." : "Item inserido.",
    );
    onInserido();
    onOpenChange(false);
    limpar();
  }

  function limpar() {
    setSelecionado(null);
    setQuantidade("1");
    setDescricaoManual("");
    setUnidadeManual("");
    setQuantidadeManual("1");
    setDescricaoEtapa("");
  }

  return (
    <Dialog open={aberto} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(92vh,760px)] w-full flex-col gap-4 overflow-hidden sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Adicionar ao orçamento</DialogTitle>
          <DialogDescription>
            O preço da lista é o da base de referência. Ao inserir, o orçamento
            recalcula o custo unitário com os encargos desta obra.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="destino">Dentro de</Label>
          <Select
            value={paiId}
            onValueChange={(valor) => setPaiId(valor ?? "__raiz__")}
          >
            <SelectTrigger id="destino">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opcoesDePai.map((opcao) => (
                <SelectItem key={opcao.id} value={opcao.id}>
                  {opcao.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Tabs defaultValue="base" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="w-full">
            <TabsTrigger value="base" className="flex-1">
              Da base
            </TabsTrigger>
            <TabsTrigger value="manual" className="flex-1">
              Manual
            </TabsTrigger>
            <TabsTrigger value="etapa" className="flex-1">
              Nova etapa
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="base"
            className="mt-3 flex min-h-0 flex-1 flex-col gap-3 data-[hidden]:hidden"
          >
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={consulta}
                onChange={(event) => setConsulta(event.target.value)}
                placeholder="alvenaria un:m2 preco:>50 base:sinapi"
                className="pl-9"
                aria-label="Buscar composição"
              />
            </div>

            {dados.degradado ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <TriangleAlert className="size-3.5 shrink-0" />
                Busca sem Meilisearch: resultados vêm do banco, sem correção de
                digitação.
              </p>
            ) : null}

            {dados.desconhecidos.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                Filtro ignorado:{" "}
                <code className="rounded bg-muted px-1">
                  {dados.desconhecidos.join(", ")}
                </code>
              </p>
            ) : null}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border">
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_2.75rem_7.25rem] gap-3 border-b bg-muted/40 px-3 py-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                <span>Código</span>
                <span>Composição</span>
                <span className="text-center">Un.</span>
                <span className="text-right">Preço da base</span>
              </div>

              <div className="min-h-56 flex-1 overflow-y-auto">
                {buscando && resultados.length === 0 ? (
                  <p className="flex h-56 items-center justify-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    Buscando…
                  </p>
                ) : erroBusca ? (
                  <p className="p-4 text-sm text-destructive">{erroBusca}</p>
                ) : resultados.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">
                    Nenhuma composição encontrada. Importe uma base com{" "}
                    <code className="rounded bg-muted px-1">
                      npm run import:sinapi
                    </code>{" "}
                    ou use a aba Manual.
                  </p>
                ) : (
                  <ul className="divide-y">
                    {resultados.map((resultado) => {
                      const ativo = selecionado?.id === resultado.id;
                      return (
                        <li key={resultado.id}>
                          <button
                            type="button"
                            onClick={() => setSelecionado(resultado)}
                            className={cn(
                              "grid w-full grid-cols-[5.5rem_minmax(0,1fr)_2.75rem_7.25rem] items-start gap-3 px-3 py-2.5 text-left",
                              ativo ? "bg-accent" : "hover:bg-accent/50",
                            )}
                          >
                            <span className="num pt-0.5 text-xs text-muted-foreground">
                              {resultado.code}
                            </span>
                            <span className="min-w-0">
                              <span className="line-clamp-2 text-sm leading-snug">
                                {resultado.description}
                              </span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
                                <span>
                                  {resultado.origin === "propria"
                                    ? "Própria"
                                    : resultado.baseName}
                                </span>
                                {resultado.group ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span className="line-clamp-1">
                                      {resultado.group}
                                    </span>
                                  </>
                                ) : null}
                                {formatarReferencia(resultado) ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span>{formatarReferencia(resultado)}</span>
                                  </>
                                ) : null}
                                {resultado.uf ? (
                                  <>
                                    <span aria-hidden>·</span>
                                    <span>{resultado.uf}</span>
                                  </>
                                ) : null}
                              </span>
                            </span>
                            <span className="num-sans pt-0.5 text-center text-xs text-muted-foreground">
                              {resultado.unit}
                            </span>
                            <span className="flex items-start justify-end gap-1.5">
                              <span className="num text-sm leading-snug">
                                {formatarMoeda(resultado.unitPrice)}
                              </span>
                              {ativo ? (
                                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                              ) : (
                                <span className="size-3.5 shrink-0" />
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {selecionado ? (
              <div className="shrink-0 space-y-3 rounded-lg border bg-muted/30 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm leading-snug font-medium">
                      {selecionado.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="outline" className="num">
                        {selecionado.code}
                      </Badge>
                      <Badge variant="secondary">
                        {selecionado.origin === "propria"
                          ? "Composição própria"
                          : selecionado.baseName}
                      </Badge>
                      {rotuloEncargos(selecionado) ? (
                        <Badge variant="outline">{rotuloEncargos(selecionado)}</Badge>
                      ) : null}
                      {selecionado.componentCount != null ? (
                        <Badge variant="ghost">
                          {selecionado.componentCount}{" "}
                          {selecionado.componentCount === 1
                            ? "componente"
                            : "componentes"}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Unidade</dt>
                    <dd className="num-sans">{selecionado.unit}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      Preço unitário
                    </dt>
                    <dd className="num">{formatarMoeda(selecionado.unitPrice)}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">
                      Referência
                    </dt>
                    <dd>
                      {[formatarReferencia(selecionado), selecionado.uf]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-muted-foreground">Grupo</dt>
                    <dd className="truncate" title={selecionado.group ?? undefined}>
                      {selecionado.group ?? "—"}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-end gap-3 border-t pt-3">
                  <div className="w-32 space-y-1.5">
                    <Label htmlFor="quantidade-base">Quantidade</Label>
                    <Input
                      id="quantidade-base"
                      value={quantidade}
                      inputMode="decimal"
                      onChange={(event) => setQuantidade(event.target.value)}
                    />
                  </div>
                  <p className="min-w-40 flex-1 pb-1 text-sm">
                    <span className="text-muted-foreground">Estimativa na base · </span>
                    <span className="num font-medium">
                      {totalEstimado
                        ? `${formatarQuantidade(quantidade)} ${selecionado.unit} = ${formatarMoeda(totalEstimado)}`
                        : "informe a quantidade"}
                    </span>
                  </p>
                  <Button
                    disabled={enviando || !parseNumeroDigitado(quantidade)}
                    onClick={() => {
                      const qtd = parseNumeroDigitado(quantidade);
                      if (!qtd) {
                        toast.error("Quantidade inválida.");
                        return;
                      }
                      inserir({
                        kind: "ITEM",
                        description: selecionado.description,
                        unit: selecionado.unit,
                        quantity: qtd,
                        compositionId: selecionado.id,
                      });
                    }}
                  >
                    {enviando ? <Loader2 className="animate-spin" /> : null}
                    Inserir
                  </Button>
                </div>
              </div>
            ) : (
              <p className="shrink-0 text-xs text-muted-foreground">
                Selecione uma composição para ver preço, unidade, grupo e a
                estimativa da quantidade.
              </p>
            )}
          </TabsContent>

          <TabsContent value="manual" className="mt-3 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="descricao-manual">Descrição</Label>
              <Input
                id="descricao-manual"
                value={descricaoManual}
                onChange={(event) => setDescricaoManual(event.target.value)}
                placeholder="Locação de container para escritório"
              />
            </div>

            <div className="flex gap-3">
              <div className="w-28 space-y-2">
                <Label htmlFor="unidade-manual">Unidade</Label>
                <Input
                  id="unidade-manual"
                  value={unidadeManual}
                  onChange={(event) => setUnidadeManual(event.target.value)}
                  placeholder="MES"
                />
              </div>
              <div className="w-40 space-y-2">
                <Label htmlFor="quantidade-manual">Quantidade</Label>
                <Input
                  id="quantidade-manual"
                  value={quantidadeManual}
                  inputMode="decimal"
                  onChange={(event) => setQuantidadeManual(event.target.value)}
                />
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Item sem base oficial: o custo unitário fica em branco para você
              preencher na planilha depois da inserção.
            </p>

            <DialogFooter>
              <Button
                disabled={!descricaoManual.trim() || enviando}
                onClick={() =>
                  inserir({
                    kind: "ITEM",
                    description: descricaoManual,
                    unit: unidadeManual || null,
                    quantity: quantidadeManual.replace(",", "."),
                  })
                }
              >
                {enviando ? <Loader2 className="animate-spin" /> : null}
                Inserir item
              </Button>
            </DialogFooter>
          </TabsContent>

          <TabsContent value="etapa" className="mt-3 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="descricao-etapa">Nome da etapa</Label>
              <Input
                id="descricao-etapa"
                value={descricaoEtapa}
                onChange={(event) => setDescricaoEtapa(event.target.value)}
                placeholder="Instalações elétricas"
              />
            </div>

            <DialogFooter>
              <Button
                disabled={!descricaoEtapa.trim() || enviando}
                onClick={() =>
                  inserir({ kind: "GROUP", description: descricaoEtapa })
                }
              >
                {enviando ? <Loader2 className="animate-spin" /> : null}
                Criar etapa
              </Button>
            </DialogFooter>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
