# OrçaEng

Plataforma de orçamento de obras: bases oficiais de preço, composições próprias
e filtros avançados sobre a árvore do orçamento.

## O que o MVP faz

- **Orçamento em árvore** com etapas, subetapas e itens sem limite de
  profundidade, edição inline de quantidade e custo, e o total geral
  recalculando a cada tecla.
- **Bases oficiais** importadas do SINAPI por UF, referência e regime de
  desoneração, com custo unitário congelado no item.
- **Busca em uma caixa só**: `alvenaria un:m2 preco:>80 status:divergente`, com
  filtros salvos e memória por orçamento.
- **Versionamento**: orçamento aprovado não é editável; cria-se a próxima versão
  a partir dele.
- **Conferência por item**: pendente, aprovado ou divergente, com contadores no
  topo que também funcionam como filtro.

## Início rápido

```bash
npm install
npm run setup:env
npm run db:local
npm run db:migrate
npm run db:seed
npm run dev
```

A aplicação sobe em `http://localhost:3000`. O seed cria duas contas locais:

| Papel | E-mail | Senha |
| --- | --- | --- |
| Administrador (`owner`) | `admin@orcaeng.local` | `orcaeng-admin` |
| Orçamentista | `exemplo@orcaeng.local` | `orcaeng-exemplo` |

Detalhes, variáveis de ambiente e solução de problemas em
[docs/setup.md](./docs/setup.md).

## Estrutura

```
backend/    domínio: Prisma, motor de cálculo, importador, busca, autenticação
frontend/   Next.js App Router, componentes e server actions
docs/       documentação técnica
scripts/    utilitários do repositório
```

São npm workspaces com um único deploy: o frontend importa o backend como
pacote local e o Next compila os dois juntos.

## Documentação

| Documento | Conteúdo |
| --- | --- |
| [setup.md](./docs/setup.md) | Ambiente local, scripts e variáveis |
| [arquitetura.md](./docs/arquitetura.md) | Organização do código e decisões |
| [modelo-de-dados.md](./docs/modelo-de-dados.md) | Schema e suas escolhas |
| [motor-de-calculo.md](./docs/motor-de-calculo.md) | Cálculo, precisão e BDI |
| [importacao-sinapi.md](./docs/importacao-sinapi.md) | Importar planilhas oficiais |
| [busca-e-filtros.md](./docs/busca-e-filtros.md) | Gramática do filtro e indexação |

## Comandos

```bash
npm run dev         # desenvolvimento
npm run build       # build de produção
npm test            # testes do motor de cálculo e dos parsers
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit nos dois workspaces
```

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind 4 · shadcn/ui · Prisma 7 ·
PostgreSQL 17 · Meilisearch · Better Auth · decimal.js · TanStack Table ·
Vitest
