# Busca e filtros

O produto tem **uma caixa de texto** onde o orçamentista escreve como pensa, em
vez de seis dropdowns encadeados:

```
alvenaria bloco un:m2 preco:>80 base:sinapi
```

Código em `backend/src/search/query-parser.ts` (gramática),
`backend/src/search/search.ts` (catálogo) e `backend/src/budget/filter.ts`
(árvore do orçamento).

## Gramática

Um termo sem `:` é texto livre. Um termo `chave:valor` é um token estruturado.
Tokens são combinados com **E**; múltiplos valores dentro de um token, com **OU**.

| Chave | Aliases | Exemplo | Onde vale |
| --- | --- | --- | --- |
| `base` | `fonte` | `base:sinapi` | catálogo e orçamento |
| `un` | `und`, `unidade` | `un:m2,m3` | catálogo e orçamento |
| `grupo` | `classe` | `grupo:"FUNDACOES E ESTRUTURAS"` | catálogo |
| `preco` | `preço`, `valor`, `custo` | `preco:>80` | catálogo e orçamento |
| `tipo` | — | `tipo:item` | catálogo e orçamento |
| `origem` | — | `origem:manual` | catálogo e orçamento |
| `status` | `situacao` | `status:divergente` | orçamento |
| `etapa` | — | `etapa:fundacoes` | orçamento |

Um token com chave desconhecida não é descartado em silêncio: ele volta em
`desconhecidos` e a interface avisa que foi ignorado.

### Valores

- **Múltiplos**: separados por vírgula — `un:m2,m3`
- **Com espaço**: entre aspas — `grupo:"FUNDACOES E ESTRUTURAS"`
- **Numéricos**: aceitam `>`, `>=`, `<`, `<=`, `=` e intervalo `50..200`
- **Formato numérico**: `1.234,56` e `1234.56` são equivalentes
- **Acento e caixa**: irrelevantes — `status:DIVERGENTE` e `situacao:divergente`
  fazem a mesma coisa

## Onde cada filtro roda

**Catálogo** (`/composicoes`, diálogo de inclusão): filtra no Meilisearch, porque
são centenas de milhares de registros.

**Árvore do orçamento**: `construirFiltro` devolve um predicado JavaScript que
roda no cliente. O orçamento inteiro já veio numa consulta; ir ao servidor a cada
tecla só adicionaria latência. O mesmo parser alimenta os dois — uma gramática
só para o usuário aprender.

`origem`, `base` e `preco` só se aplicam a itens: etapa é um título, e deixá-la
passar nesses filtros encheria o resultado de cabeçalho sem item correspondente.

Ao filtrar a árvore, os **ancestrais** de cada resultado aparecem como linha de
contexto, em cinza. Mostrar "Concretagem de sapatas" sem dizer que ela está
dentro de "Fundações" tira do orçamentista a noção de onde o item vive.

## Segurança

Valores nunca são concatenados direto na expressão de filtro. `escapeFilterValue`
escapa aspas e barras invertidas antes de montar o filtro do Meilisearch — sem
isso, um valor com aspas quebraria a expressão e permitiria injetar condições, o
equivalente a SQL injection na busca.

O isolamento por organização também não vem do cliente: `/api/busca` lê o
`organizationId` da sessão. Aceitá-lo por query string entregaria o catálogo
próprio de qualquer empresa a quem trocasse o parâmetro na URL.

## Estado do filtro

| Onde | O quê | Por quê |
| --- | --- | --- |
| URL (`?filtro=`) | Filtro atual do orçamento | Link com filtro aplicado abre a mesma visão para o colega |
| `SavedFilter` | Filtros nomeados | Reutilizar "Divergentes da fundação" sem redigitar; opcionalmente compartilhado com a equipe |
| `FilterMemory` | Último filtro por orçamento | Reabrir a tela devolve a visão anterior |

A memória é gravada com debounce de 800ms — gravar a cada tecla encheria o banco
de escrita inútil. Falha ao gravar é silenciosa: é conveniência, não pode
atrapalhar quem está orçando.

Os contadores de status no topo (`12 pendente`, `3 divergente`) são botões: clicar
liga e desliga o token `status:` correspondente.

## Meilisearch

Dois índices: `composicoes` e `insumos`.

Escolhas de configuração que valem explicação:

- **`code` antes de `description`** em `searchableAttributes`: quem digita
  `103324` quer aquele código no topo, não uma descrição que por acaso contenha
  o número.
- **Typo tolerance desligada em `code`**: código é número; tolerar erro ali só
  traria ruído.
- **Stop words** (`de`, `da`, `com`, `para`…): aparecem em quase toda descrição
  oficial e não ajudam a discriminar.
- **Sinônimos**: `argamassa` ↔ `massa`, `alvenaria` ↔ `parede`, `concreto` ↔
  `betão`. O vocabulário do canteiro não é o da planilha.

O índice guarda apenas o que a lista de resultados mostra ou filtra. Nada de
dado de projeto entra ali, porque o índice de catálogo é compartilhado.

### Reindexação

```bash
npm run search:reindex
```

Usa cursor paginado, então roda com centenas de milhares de registros sem
carregar tudo na memória. Precisa ser executada depois de cada importação.

### Modo degradado

Se o Meilisearch não responder, a busca cai para consulta direta no PostgreSQL.
Funciona, mas perde tolerância a erro de digitação, ranqueamento e facetas — por
isso a interface mostra um aviso explícito em vez de fingir que está tudo bem.

Isso significa que o ambiente local funciona sem subir o Meilisearch; a
experiência é que fica pior.
