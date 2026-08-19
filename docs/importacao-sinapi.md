# Importação de bases oficiais (SINAPI)

Código em `backend/src/bases/sinapi/`. CLI em `backend/scripts/import-sinapi.ts`.

## Uso

```bash
# Insumos (traz preço unitário por UF/referência)
npm run import:sinapi -- \
  --file ./data/SINAPI_Preco_Ref_Insumos_MG_012026_NaoDesonerado.xlsx \
  --tipo insumos --uf MG --ref 2026-01 --desonerado false

# Composições analíticas (traz os componentes e coeficientes)
npm run import:sinapi -- \
  --file ./data/SINAPI_Custo_Ref_Composicoes_Analitico_MG_012026_NaoDesonerado.xlsx \
  --tipo composicoes --uf MG --ref 2026-01 --desonerado false

# Depois de importar, atualize o índice de busca
npm run search:reindex
```

**Importe insumos antes de composições.** O arquivo analítico referencia insumos
por código; sem eles, os componentes ficam órfãos e entram na contagem de
`ignorados`.

### Flags

| Flag | Obrigatória | Descrição |
| --- | --- | --- |
| `--file` | sim | Caminho do `.xlsx` |
| `--tipo` | sim | `insumos` ou `composicoes` |
| `--uf` | sim | Sigla da UF (ex.: `MG`) |
| `--ref` | sim | Referência no formato `AAAA-MM` |
| `--desonerado` | não | `true` / `false` (padrão `false`) |
| `--base` | não | Slug da base (padrão `sinapi`) |
| `--dry-run` | não | Lê e valida sem gravar nada |
| `--force` | não | Reimporta mesmo com checksum idêntico |
| `--limit` | não | Para após N registros; útil para inspecionar arquivo novo |

Ao inspecionar uma planilha que você nunca viu, comece por
`--dry-run --limit 200`: o relatório mostra quantos registros foram entendidos e
lista os avisos de coluna não reconhecida, sem tocar no banco.

## Streaming, não `readFile`

O analítico de uma UF passa de 200 MB. O importador usa o `WorkbookReader` do
`exceljs`, que percorre o arquivo linha a linha em vez de materializar a planilha
inteira na memória — carregar tudo estouraria o heap do Node em máquina comum.

A gravação acontece em lotes com `INSERT ... ON CONFLICT`, não linha a linha.

## Normalização

As publicações da Caixa mudam de layout entre meses e entre UFs: cabeçalho com
acento diferente, coluna renomeada, linha de título antes do cabeçalho. Fixar
índice de coluna quebraria na primeira referência nova.

O importador trabalha com o cabeçalho **normalizado** (sem acento, sem
pontuação, caixa alta) e uma tabela de sinônimos por coluna canônica. `CÓDIGO DA
COMPOSIÇÃO`, `Codigo Composicao` e `COD. COMPOSIÇÃO` mapeiam para o mesmo campo.

Outras normalizações aplicadas:

| Item | Tratamento |
| --- | --- |
| Número | Aceita `1.234,56` e `1234.56`; converte para decimal canônico |
| Célula de fórmula | Lê o `result` calculado pelo Excel |
| Vazio / `-` / `--` | Vira `null`, não zero — não é o mesmo que preço zero |
| Unidade | `M²` e `m2` viram `M2`; `M³` vira `M3` |
| Categoria do insumo | Deduzida da descrição e da unidade (material, mão de obra, equipamento…) |
| Regime de mão de obra | Horista ou mensalista, quando identificável na descrição |

## Idempotência

O SHA-256 do arquivo é gravado em `PriceBaseRelease.sourceChecksum`. Rodar o
mesmo arquivo de novo é detectado e ignorado, a menos que você passe `--force`.

Reimportar uma referência **atualizada** (mesmo mês, arquivo corrigido pela
Caixa) funciona: os `upsert` por `(base, código)` e `(release, item)` atualizam
o que mudou sem duplicar nada.

A importação **não** altera orçamentos existentes. Todo item de orçamento carrega
`unitCostSnapshot` congelado — ver [modelo-de-dados.md](./modelo-de-dados.md).

## Relatório

Ao final, a CLI imprime uma tabela:

```
release      cmlq2x8y0000...
insumos      12.431
composições   3.208
componentes  48.902
preços       15.639
ignorados        17
duração (s)    94.3
```

`ignorados` conta linhas que não puderam ser interpretadas — cabeçalho repetido
no meio do arquivo, linha de rodapé, componente apontando para código
inexistente. Um punhado é normal; centenas indicam que o layout mudou e a tabela
de sinônimos em `normalize.ts` precisa de um alias novo.

Os avisos aparecem logo abaixo, um por linha.

## Sem a planilha oficial

`npm run db:seed` popula um conjunto pequeno de insumos e composições no mesmo
formato da base real, mais um projeto e um orçamento de demonstração. Os custos
unitários do seed são calculados pelo próprio motor, então batem com o que a
aplicação recalcula.

## Depois de importar

O Meilisearch **não** é atualizado pela importação. Rode:

```bash
npm run search:reindex
```

A reindexação usa cursor paginado, então funciona com centenas de milhares de
registros sem carregar tudo na memória.
