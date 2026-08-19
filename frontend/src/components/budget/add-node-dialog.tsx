"use client";

import { useEffect, useMemo, useState } from "react";
import type { BudgetNodeDTO } from "@orcaeng/backend/budget";
import { Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { inserirNoAction } from "@/app/(app)/orcamentos/[orcamentoId]/actions";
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
  type ResultadoCatalogo,
} from "@/lib/catalog";
import { formatarMoeda } from "@/lib/format";
import { cn } from "@/lib/utils";

interface AddNodeDialogProps {
  budgetId: string;
  grupos: BudgetNodeDTO[];
  aberto: boolean;
  onOpenChange: (aberto: boolean) => void;
  /** Chamado apos inserir, para a tela recarregar os nos do servidor. */
  onInserido: () => void;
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
  // Guardar a consulta junto do resultado evita spinner preso: "buscando" e
  // simplesmente "o que tenho na tela ainda nao e desta consulta".
  const [resposta, setResposta] = useState<{
    consulta: string;
    itens: ResultadoCatalogo[];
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
      porPagina: 30,
      signal: controlador.signal,
    })
      .then((resultado) =>
        setResposta({
          consulta: consultaAtrasada,
          itens: resultado.resultados,
          erro: null,
        }),
      )
      .catch((erro: unknown) => {
        if (controlador.signal.aborted) return;
        setResposta({
          consulta: consultaAtrasada,
          itens: [],
          erro: erro instanceof Error ? erro.message : "Falha na busca.",
        });
      });

    return () => controlador.abort();
  }, [consultaAtrasada, aberto]);

  const buscando = resposta?.consulta !== consultaAtrasada;
  const resultados = resposta?.itens ?? [];
  const erroBusca = resposta?.erro ?? null;

  const opcoesDePai = useMemo(
    () => [{ id: "__raiz__", rotulo: "Raiz do orçamento" }].concat(
      grupos.map((grupo) => ({
        id: grupo.id,
        rotulo: `${grupo.code ? `${grupo.code} ` : ""}${grupo.description}`,
      })),
    ),
    [grupos],
  );

  async function inserir(dados: {
    kind: "GROUP" | "ITEM";
    description: string;
    unit?: string | null;
    quantity?: string | null;
    compositionId?: string | null;
  }) {
    setEnviando(true);

    const resposta = await inserirNoAction({
      budgetId,
      parentId: paiId === "__raiz__" ? null : paiId,
      ...dados,
    });

    setEnviando(false);

    if (!resposta.ok) {
      toast.error(resposta.erro ?? "Não foi possível inserir.");
      return;
    }

    toast.success(dados.kind === "GROUP" ? "Etapa criada." : "Item inserido.");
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
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Adicionar ao orçamento</DialogTitle>
          <DialogDescription>
            Itens vindos da base entram com o custo unitário já calculado com os
            encargos deste orçamento.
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

        <Tabs defaultValue="base">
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

          <TabsContent value="base" className="space-y-3">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={consulta}
                onChange={(event) => setConsulta(event.target.value)}
                placeholder="alvenaria un:m2 preco:>50"
                className="pl-9"
                aria-label="Buscar composição"
              />
            </div>

            <div className="h-64 overflow-y-auto rounded-md border">
              {buscando && resultados.length === 0 ? (
                <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Buscando…
                </p>
              ) : erroBusca ? (
                <p className="p-4 text-sm text-destructive">{erroBusca}</p>
              ) : resultados.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  Nenhuma composição encontrada. Importe uma base com{" "}
                  <code className="rounded bg-muted px-1">npm run import:sinapi</code> ou
                  use a aba Manual.
                </p>
              ) : (
                <ul>
                  {resultados.map((resultado) => (
                    <li key={resultado.id}>
                      <button
                        type="button"
                        onClick={() => setSelecionado(resultado)}
                        className={cn(
                          "flex w-full items-start gap-3 border-b px-3 py-2 text-left last:border-b-0",
                          selecionado?.id === resultado.id
                            ? "bg-accent"
                            : "hover:bg-accent/50",
                        )}
                      >
                        <span className="num shrink-0 text-xs text-muted-foreground">
                          {resultado.code}
                        </span>
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="line-clamp-2">{resultado.description}</span>
                          <span className="text-xs text-muted-foreground">
                            {resultado.baseName} · {resultado.unit}
                            {resultado.priceReference ? ` · ${resultado.priceReference}` : ""}
                          </span>
                        </span>
                        <span className="num shrink-0 text-sm">
                          {formatarMoeda(resultado.unitPrice)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-end gap-3">
              <div className="w-40 space-y-2">
                <Label htmlFor="quantidade-base">Quantidade</Label>
                <Input
                  id="quantidade-base"
                  value={quantidade}
                  inputMode="decimal"
                  onChange={(event) => setQuantidade(event.target.value)}
                />
              </div>
              <p className="flex-1 pb-2 text-xs text-muted-foreground">
                {selecionado
                  ? `${selecionado.code} · ${selecionado.unit}`
                  : "Selecione uma composição na lista."}
              </p>
              <Button
                disabled={!selecionado || enviando}
                onClick={() =>
                  selecionado &&
                  inserir({
                    kind: "ITEM",
                    description: selecionado.description,
                    unit: selecionado.unit,
                    quantity: quantidade.replace(",", "."),
                    compositionId: selecionado.id,
                  })
                }
              >
                {enviando ? <Loader2 className="animate-spin" /> : null}
                Inserir
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="manual" className="space-y-4">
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

          <TabsContent value="etapa" className="space-y-4">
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
                onClick={() => inserir({ kind: "GROUP", description: descricaoEtapa })}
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
