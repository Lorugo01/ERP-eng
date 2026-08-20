# Arquitetura

## Visão geral

O OrçaEng é um monólito Next.js com o domínio isolado num pacote separado. Não
existe API REST entre frontend e backend: as telas chamam funções do domínio
através de Server Components e Server Actions, e o único endpoint HTTP próprio é
`/api/busca`, que existe porque a busca precisa ser chamada do navegador a cada
tecla digitada.

```
┌─────────────────────────────────────────────────────┐
│ frontend/  (@orcaeng/frontend)                      │
│   app/          rotas, layouts, server actions      │
│   components/   UI (shadcn + componentes de domínio)│
│   lib/          formatação, sessão, rotas, fetch    │
└───────────────┬─────────────────────────────────────┘
                │ import direto (mesmo processo)
┌───────────────▼─────────────────────────────────────┐
│ backend/  (@orcaeng/backend)                        │
│   calc/     motor de cálculo (puro, testado)        │
│   budget/   leitura e mutação de orçamentos         │
│   bases/    importador SINAPI                       │
│   search/   Meilisearch + parser de tokens          │
│   auth/     Better Auth, papéis e permissões        │
│   filters/  filtros salvos e memória de filtro      │
└───────────────┬─────────────────────────────────────┘
                │ Prisma 7 + adapter-pg
        ┌───────▼────────┐   ┌──────────────┐
        │  PostgreSQL 17 │   │ Meilisearch  │
        └────────────────┘   └──────────────┘
```

## Por que workspaces e não uma pasta `src/server`

O domínio precisa rodar fora do Next: a importação do SINAPI é um script de
linha de comando que processa planilhas de centenas de megabytes, e a reindexação
é um job. Se esse código morasse dentro de `app/`, cada script teria que carregar
o runtime do Next para nada.

A separação também deixa a fronteira explícita. O `backend/package.json` declara
o que é público em `exports`; qualquer import fora dessa lista falha na
compilação. Módulos pesados ficam em subcaminhos próprios (`/bases`, `/search`)
para não entrarem no bundle de quem só precisa do domínio de orçamento.

O pacote é distribuído como TypeScript puro, sem passo de build: o
`next.config.ts` o inclui em `transpilePackages` e o Next compila junto com a
aplicação. Isso elimina o ciclo "editar, buildar, testar" durante o
desenvolvimento. Dentro do backend só existem caminhos relativos — um alias `@/`
não seria resolvido pelo compilador do frontend.

`pg`, `@prisma/adapter-pg` e `exceljs` estão em `serverExternalPackages` porque
têm binário nativo ou leem arquivo em streaming, e não sobrevivem ao bundling.

### Módulos que rodam nos dois lados

`calc/`, `search/query-parser.ts` e `budget/filter.ts` não fazem I/O e são
importados também pelo navegador. Isso é deliberado: o total do orçamento e o
resultado do filtro precisam ser idênticos no cliente e no servidor, e a única
forma de garantir isso é usar o mesmo código. Como consequência, essas três
áreas são as mais cobertas por teste — elas não podem divergir.

Componentes `"use client"` não podem importar os barrels `@orcaeng/backend/budget`,
`/filters` ou `/search`: o Webpack segue o reexport e puxa Prisma (`server-only`).
Use os subcaminhos puros (`budget/types`, `budget/filter`, `filters/types`,
`search/dto`, `auth/access`, `permissions`).

## Fluxo de uma edição no orçamento

O caso que define a sensação do produto: mudar uma quantidade e ver o total geral
mudar na hora.

1. `NumericCell` valida o que foi digitado e chama `onCommit`.
2. `BudgetTree` aplica a mudança no estado local e roda `computeBudgetTotals` —
   **o mesmo motor que roda no servidor**, no navegador. O total geral atualiza
   sincronamente.
3. Em paralelo, a Server Action `atualizarNoAction` persiste e recalcula no
   servidor, que é a fonte da verdade.
4. Se o servidor recusar, o valor anterior (guardado antes do envio) é
   restaurado e um toast explica o motivo.

Esperar o servidor a cada tecla tornaria a digitação de uma planilha inteira
insuportável. Rodar o mesmo motor dos dois lados é o que permite ser otimista
sem arriscar divergência de centavos.

## Autenticação e autorização

O Better Auth cuida de sessão e credenciais; o plugin de organização cuida do
multi-tenant. Há quatro papéis (`owner`, `admin`, `orcamentista`,
`visualizador`) definidos em `backend/src/auth/permissions.ts` com um vocabulário
de recursos próprio do domínio (`projeto`, `orcamento`, `composicao`, `base`,
`filtro`).

Três camadas de proteção, com propósitos distintos:

| Camada | Arquivo | Responsabilidade |
| --- | --- | --- |
| Proxy (middleware) | `frontend/src/proxy.ts` | Redireciona quem não tem cookie. Só olha o cookie — é barato e roda em toda navegação |
| Página | `requireContext()` | Resolve sessão + organização ativa. Redireciona para `/entrar` se faltar |
| Ação | `requireContextOuErro()` + `assertCan()` | Propaga erro em vez de redirecionar, e verifica a permissão do papel |

O proxy **não** é a camada de segurança: ele confia na presença do cookie sem
validá-lo, para não fazer consulta de banco em cada navegação. A validação real
acontece na página e na action.

## Estado no cliente

- **URL** (`nuqs`) para o filtro do orçamento. Um link com filtro aplicado abre a
  mesma visão para outra pessoa.
- **Banco** (`FilterMemory`) para o último filtro de cada orçamento, gravado com
  debounce de 800ms. Reabrir o orçamento devolve a visão anterior.
- **React state** para o resto. Não há gerenciador de estado global: o dado do
  orçamento vem inteiro numa consulta e vive no componente que o edita.

## Stack

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) | Server Components eliminam a camada de API para leitura |
| UI | Tailwind 4 + shadcn/ui (Base UI) | Componentes acessíveis sem dependência de design system fechado |
| Tabela | TanStack Table v9 + Virtual | Orçamento real passa de mil linhas |
| Precisão | decimal.js | Ponto flutuante em dinheiro gera divergência de centavos |
| ORM | Prisma 7 + adapter-pg | Tipagem do schema e migrations versionadas |
| Busca | Meilisearch | Tolerância a erro de digitação e facetas, com fallback para Postgres |
| Testes | Vitest | Cobre o que é puro: cálculo, parser e normalização |
