"use client";

import { useMemo, useRef, useState } from "react";
import type { BudgetNodeDTO } from "@orcaeng/backend/budget/types";
import { normalizarTexto, type FiltroOrcamento } from "@orcaeng/backend/budget/filter";
import type { FiltroSalvoDTO } from "@orcaeng/backend/filters/types";
import { Command as CommandPrimitive } from "cmdk";
import { Bookmark, Check, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import {
  excluirFiltroAction,
  salvarFiltroAction,
} from "@/app/(app)/orcamentos/[orcamentoId]/filter-actions";
import { SUGESTOES } from "@/components/budget/filter-model";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

interface FilterBarProps {
  consulta: string;
  onConsultaChange: (consulta: string) => void;
  filtro: FiltroOrcamento;
  nos: readonly BudgetNodeDTO[];
  projectId: string;
  filtrosSalvos: FiltroSalvoDTO[];
  onFiltrosSalvosChange: (filtros: FiltroSalvoDTO[]) => void;
  /** Quantos nos casaram com o filtro atual. */
  encontrados: number;
}

/**
 * Caixa unica de filtro no estilo command palette.
 *
 * Substitui a fileira de dropdowns que a concorrencia usa: o orcamentista
 * escreve `alvenaria un:m2 status:divergente` numa linha so, e o sistema sugere
 * as chaves e os valores que existem de fato neste orcamento — oferecer "un:kg"
 * quando nao ha nenhum item em kg so faria o usuario perder tempo.
 */
export function FilterBar({
  consulta,
  onConsultaChange,
  filtro,
  nos,
  projectId,
  filtrosSalvos,
  onFiltrosSalvosChange,
  encontrados,
}: FilterBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [aberto, setAberto] = useState(false);
  const [nomeSalvar, setNomeSalvar] = useState("");
  const [salvandoAberto, setSalvandoAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const vocabulario = useMemo(() => extrairVocabulario(nos), [nos]);

  // O palette sugere sobre a palavra em edicao, nao sobre a consulta inteira.
  const emEdicao = consulta.slice(consulta.lastIndexOf(" ") + 1);
  const sugestoes = montarSugestoes(emEdicao, vocabulario);

  function aplicarSugestao(texto: string) {
    const inicio = consulta.lastIndexOf(" ") + 1;
    const prefixo = consulta.slice(0, inicio);
    // Chave sem valor continua a edicao; token completo ganha espaco e libera
    // o proximo.
    const completo = !texto.endsWith(":");

    onConsultaChange(`${prefixo}${texto}${completo ? " " : ""}`);
    inputRef.current?.focus();
    setAberto(!completo);
  }

  function removerToken(raw: string) {
    onConsultaChange(consulta.replace(raw, "").replace(/\s{2,}/g, " ").trim());
  }

  async function salvar() {
    if (!nomeSalvar.trim()) return;

    setSalvando(true);
    const resposta = await salvarFiltroAction({
      nome: nomeSalvar,
      consulta,
      projectId,
    });
    setSalvando(false);

    if (!resposta.ok) {
      toast.error(resposta.erro ?? "Não foi possível salvar.");
      return;
    }

    onFiltrosSalvosChange(resposta.filtros ?? []);
    setNomeSalvar("");
    setSalvandoAberto(false);
    toast.success("Filtro salvo.");
  }

  async function excluir(id: string) {
    const resposta = await excluirFiltroAction({ id, projectId });

    if (!resposta.ok) {
      toast.error(resposta.erro ?? "Não foi possível excluir.");
      return;
    }

    onFiltrosSalvosChange(resposta.filtros ?? []);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        {/*
          O cmdk cuida da navegacao por teclado (setas, Enter, Home/End). O
          filtro proprio dele fica desligado: quem decide o que sugerir e
          montarSugestoes, que so oferece valores presentes no orcamento.
        */}
        <Command
          shouldFilter={false}
          loop
          className="relative min-w-0 flex-1 overflow-visible bg-transparent p-0"
        >
          <div className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <CommandPrimitive.Input
              ref={inputRef}
              value={consulta}
              onValueChange={(valor) => {
                onConsultaChange(valor);
                setAberto(true);
              }}
              onFocus={() => setAberto(true)}
              onBlur={() => setAberto(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  if (aberto) setAberto(false);
                  else onConsultaChange("");
                }
              }}
              placeholder="Filtrar: descrição, un:m2, preco:>100, status:divergente"
              aria-label="Filtrar itens do orçamento"
              className={cn(
                "h-9 w-full rounded-md border border-input bg-transparent px-9 py-1 text-sm shadow-xs outline-none",
                "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
              )}
            />
            {consulta ? (
              <button
                type="button"
                // onMouseDown: o blur do input fecharia a lista antes do clique.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => onConsultaChange("")}
                aria-label="Limpar filtro"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          {aberto && sugestoes.length > 0 ? (
            <CommandList className="absolute top-full right-0 left-0 z-50 mt-1 rounded-md border bg-popover p-1 shadow-md">
              {sugestoes.map((grupo) => (
                <CommandGroup key={grupo.titulo} heading={grupo.titulo}>
                  {grupo.itens.map((item) => (
                    <CommandItem
                      key={item.valor}
                      value={item.valor}
                      onMouseDown={(event) => event.preventDefault()}
                      onSelect={() => aplicarSugestao(item.valor)}
                    >
                      <code className="num-sans rounded bg-muted px-1 text-xs">
                        {item.valor}
                      </code>
                      <span className="text-muted-foreground">{item.rotulo}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          ) : null}
        </Command>

        <Popover open={salvandoAberto} onOpenChange={setSalvandoAberto}>
          <PopoverTrigger
            render={
              <Button variant="outline" size="sm">
                <Bookmark className="size-4" />
                Filtros
                {filtrosSalvos.length > 0 ? (
                  <span className="num-sans text-muted-foreground">
                    {filtrosSalvos.length}
                  </span>
                ) : null}
              </Button>
            }
          />

          <PopoverContent align="end" className="w-80 space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium">Salvar filtro atual</p>
              <div className="flex gap-2">
                <Input
                  value={nomeSalvar}
                  onChange={(event) => setNomeSalvar(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void salvar();
                  }}
                  placeholder="Divergentes da fundação"
                  disabled={!consulta.trim()}
                />
                <Button
                  size="sm"
                  aria-label="Salvar filtro"
                  onClick={() => void salvar()}
                  disabled={!consulta.trim() || !nomeSalvar.trim() || salvando}
                >
                  <Check className="size-4" />
                </Button>
              </div>
              {!consulta.trim() ? (
                <p className="text-xs text-muted-foreground">
                  Monte um filtro antes de salvar.
                </p>
              ) : null}
            </div>

            {filtrosSalvos.length > 0 ? (
              <>
                <Separator />
                <ul className="space-y-1">
                  {filtrosSalvos.map((salvo) => (
                    <li key={salvo.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onConsultaChange(salvo.consulta);
                          setSalvandoAberto(false);
                        }}
                        className="min-w-0 flex-1 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
                      >
                        <span className="block truncate">{salvo.nome}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {salvo.consulta}
                        </span>
                      </button>
                      {salvo.proprio ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Excluir filtro ${salvo.nome}`}
                          onClick={() => void excluir(salvo.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </PopoverContent>
        </Popover>
      </div>

      {filtro.ativo || filtro.ignorados.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {filtro.consulta.tokens.map((token) => (
            <button
              key={token.raw}
              type="button"
              onClick={() => removerToken(token.raw)}
              className={cn(
                "num-sans inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
                filtro.ignorados.includes(token.raw)
                  ? "border-dashed text-muted-foreground"
                  : "bg-muted",
              )}
              title={
                filtro.ignorados.includes(token.raw)
                  ? "Este filtro não se aplica a um orçamento e foi ignorado."
                  : "Remover filtro"
              }
            >
              {token.raw}
              <X className="size-3" />
            </button>
          ))}

          <span className="text-muted-foreground">
            {encontrados} {encontrados === 1 ? "resultado" : "resultados"}
          </span>
        </div>
      ) : null}
    </div>
  );
}

interface GrupoSugestao {
  titulo: string;
  itens: { valor: string; rotulo: string }[];
}

interface Vocabulario {
  unidades: string[];
  bases: string[];
  etapas: string[];
}

/** Valores que existem de fato neste orcamento. */
function extrairVocabulario(nos: readonly BudgetNodeDTO[]): Vocabulario {
  const unidades = new Set<string>();
  const bases = new Set<string>();
  const etapas = new Set<string>();

  for (const no of nos) {
    if (no.unit) unidades.add(no.unit);
    if (no.baseSlug) bases.add(no.baseSlug);
    if (no.kind === "GROUP") etapas.add(no.description);
  }

  return {
    unidades: [...unidades].sort(),
    bases: [...bases].sort(),
    etapas: [...etapas].slice(0, 12),
  };
}

const VALORES_FIXOS: Record<string, { valor: string; rotulo: string }[]> = {
  status: [
    { valor: "pendente", rotulo: "Aguardando conferência" },
    { valor: "aprovado", rotulo: "Conferido" },
    { valor: "divergente", rotulo: "Precisa de atenção" },
  ],
  origem: [
    { valor: "oficial", rotulo: "Veio de uma base" },
    { valor: "manual", rotulo: "Digitado à mão" },
  ],
  tipo: [
    { valor: "etapa", rotulo: "Apenas etapas" },
    { valor: "item", rotulo: "Apenas itens" },
  ],
  preco: [
    { valor: ">100", rotulo: "Acima de R$ 100" },
    { valor: "50..200", rotulo: "Entre R$ 50 e R$ 200" },
  ],
};

/** Aliases aceitos pelo parser, mapeados para a chave canonica de sugestao. */
const CHAVE_CANONICA: Record<string, string> = {
  un: "unidade",
  und: "unidade",
  unidade: "unidade",
  base: "base",
  fonte: "base",
  status: "status",
  situacao: "status",
  origem: "origem",
  tipo: "tipo",
  etapa: "etapa",
  preco: "preco",
  "preço": "preco",
  valor: "preco",
  custo: "preco",
};

function montarSugestoes(emEdicao: string, vocabulario: Vocabulario): GrupoSugestao[] {
  const separador = emEdicao.indexOf(":");

  if (separador > 0) {
    const chave = CHAVE_CANONICA[emEdicao.slice(0, separador).toLowerCase()];
    if (!chave) return [];

    const parcial = normalizarTexto(emEdicao.slice(separador + 1));
    const prefixo = emEdicao.slice(0, separador + 1);

    const valores =
      chave === "unidade"
        ? vocabulario.unidades.map((un) => ({ valor: un, rotulo: "" }))
        : chave === "base"
          ? vocabulario.bases.map((base) => ({ valor: base, rotulo: "" }))
          : chave === "etapa"
            ? vocabulario.etapas.map((etapa) => ({
                valor: etapa.includes(" ") ? `"${etapa}"` : etapa,
                rotulo: "",
              }))
            : (VALORES_FIXOS[chave] ?? []);

    const itens = valores
      .filter((item) => !parcial || normalizarTexto(item.valor).includes(parcial))
      .slice(0, 10)
      .map((item) => ({ valor: `${prefixo}${item.valor}`, rotulo: item.rotulo }));

    return itens.length > 0 ? [{ titulo: "Valores", itens }] : [];
  }

  const parcial = normalizarTexto(emEdicao);
  const itens = SUGESTOES.filter(
    (sugestao) => !parcial || sugestao.chave.startsWith(parcial),
  ).map((sugestao) => ({
    valor: sugestao.chave,
    rotulo: sugestao.descricao,
  }));

  return itens.length > 0 ? [{ titulo: "Filtros", itens }] : [];
}
