"use client";

import { useEffect, useState } from "react";
import { Loader2, Search, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import {
  buscarCatalogo,
  CATALOGO_VAZIO,
  type RespostaCatalogo,
} from "@/lib/catalog";
import { formatarMoeda } from "@/lib/format";

const POR_PAGINA = 40;

/**
 * Navegador do catalogo de composicoes e insumos.
 *
 * Consulta a mesma API que o dialogo de inclusao no orcamento, entao a
 * gramatica de filtro aprendida em uma tela vale na outra.
 */
export function CatalogoBrowser() {
  const [tipo, setTipo] = useState<"composicao" | "insumo">("composicao");
  const [consulta, setConsulta] = useState("");
  const [pagina, setPagina] = useState(1);

  const consultaAtrasada = useDebouncedValue(consulta, 300);

  const [resposta, setResposta] = useState<{
    chave: string;
    dados: RespostaCatalogo;
    erro: string | null;
  } | null>(null);

  const chave = `${tipo}|${consultaAtrasada}|${pagina}`;

  useEffect(() => {
    const controlador = new AbortController();

    buscarCatalogo(consultaAtrasada, {
      tipo,
      pagina,
      porPagina: POR_PAGINA,
      signal: controlador.signal,
    })
      .then((dados) => setResposta({ chave, dados, erro: null }))
      .catch((erro: unknown) => {
        if (controlador.signal.aborted) return;
        setResposta({
          chave,
          dados: CATALOGO_VAZIO,
          erro: erro instanceof Error ? erro.message : "Falha na busca.",
        });
      });

    return () => controlador.abort();
  }, [chave, consultaAtrasada, tipo, pagina]);

  const carregando = resposta?.chave !== chave;
  const dados = resposta?.dados ?? CATALOGO_VAZIO;
  const erro = resposta?.erro ?? null;

  const totalPaginas = Math.max(1, Math.ceil(dados.total / POR_PAGINA));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Tabs
          value={tipo}
          onValueChange={(valor) => {
            setTipo(valor === "insumo" ? "insumo" : "composicao");
            setPagina(1);
          }}
        >
          <TabsList>
            <TabsTrigger value="composicao">Composições</TabsTrigger>
            <TabsTrigger value="insumo">Insumos</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative min-w-64 flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={consulta}
            onChange={(event) => {
              setConsulta(event.target.value);
              setPagina(1);
            }}
            placeholder="alvenaria bloco un:m2 preco:>50 base:sinapi"
            aria-label="Buscar no catálogo"
            className="pl-9"
          />
        </div>
      </div>

      {dados.degradado ? (
        <p className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
          <TriangleAlert className="size-4 shrink-0" />
          Busca em modo reduzido: o Meilisearch não respondeu, então os resultados vêm
          direto do banco, sem tolerância a erro de digitação.
        </p>
      ) : null}

      {dados.desconhecidos.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Ignorado por não ser um filtro conhecido:{" "}
          <code className="rounded bg-muted px-1">
            {dados.desconhecidos.join(", ")}
          </code>
        </p>
      ) : null}

      <div className="overflow-hidden rounded-lg border">
        <div className="grid grid-cols-[110px_1fr_70px_130px_120px] items-center gap-3 border-b bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
          <span>Código</span>
          <span>Descrição</span>
          <span className="text-center">Un.</span>
          <span className="text-right">Custo unitário</span>
          <span className="text-right">Base</span>
        </div>

        {carregando && dados.resultados.length === 0 ? (
          <p className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            Buscando…
          </p>
        ) : erro ? (
          <p className="py-16 text-center text-sm text-destructive">{erro}</p>
        ) : dados.resultados.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Nada encontrado. Importe uma base oficial ou ajuste os filtros.
          </p>
        ) : (
          <ul className="divide-y">
            {dados.resultados.map((item) => (
              <li
                key={item.id}
                className="grid grid-cols-[110px_1fr_70px_130px_120px] items-center gap-3 px-4 py-2.5 text-sm"
              >
                <span className="num truncate text-xs text-muted-foreground">
                  {item.code}
                </span>
                <span className="truncate" title={item.description}>
                  {item.description}
                </span>
                <span className="num-sans text-center text-xs text-muted-foreground">
                  {item.unit}
                </span>
                <span className="num text-right">{formatarMoeda(item.unitPrice)}</span>
                <span className="truncate text-right text-xs text-muted-foreground">
                  {item.origin === "propria" ? "Própria" : item.baseName}
                  {item.priceReference ? ` · ${item.priceReference}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {dados.total > POR_PAGINA ? (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {dados.total.toLocaleString("pt-BR")} resultados · página {pagina} de{" "}
            {totalPaginas}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagina <= 1 || carregando}
              onClick={() => setPagina((atual) => Math.max(1, atual - 1))}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagina >= totalPaginas || carregando}
              onClick={() => setPagina((atual) => atual + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
