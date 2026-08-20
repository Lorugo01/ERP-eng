# Ambiente local

## Pré-requisitos

| Ferramenta | Versão | Observação |
| --- | --- | --- |
| Node.js | >= 20.11 | `engines` do `package.json` raiz |
| npm | >= 10 | O projeto usa npm workspaces |
| PostgreSQL | 16 ou 17 | Instalado na máquina, porta 5432 |

O Meilisearch é opcional: sem ele a busca cai para consulta direta no Postgres
(veja [busca-e-filtros.md](./busca-e-filtros.md)). Docker não é necessário.

## Passo a passo

```bash
# 1. Dependências de todos os workspaces
npm install

# 2. Gera backend/.env e frontend/.env (mesmo BETTER_AUTH_SECRET nos dois)
npm run setup:env

# 3. Ajuste usuario/senha do Postgres em backend/.env e frontend/.env
#    se nao for postgres/postgres. Depois crie o banco:
npm run db:local

# 4. Schema Prisma
npm run db:migrate

# 5. Usuarios e orcamento de amostra
npm run db:seed

# 6. Backend (checagem do banco) + frontend (Next) em http://localhost:3000
npm run dev
```

O seed cria a organização **Escritório Exemplo** e duas contas (só para
desenvolvimento):

| Papel | E-mail | Senha |
| --- | --- | --- |
| Administrador (`owner`) | `admin@orcaeng.local` | `orcaeng-admin` |
| Orçamentista | `exemplo@orcaeng.local` | `orcaeng-exemplo` |

Entre em `/entrar`. `/criar-conta` continua disponível para cadastrar outras
pessoas.

## Variáveis de ambiente

`npm run setup:env` cria **dois** arquivos, com o mesmo `BETTER_AUTH_SECRET`:

- `backend/.env` — Prisma CLI, seed, importador
- `frontend/.env` — Next.js (o domínio Prisma roda no mesmo processo)

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | PostgreSQL local (`postgres:postgres@localhost:5432/orcaeng` no exemplo) |
| `MEILI_HOST` / `MEILI_MASTER_KEY` | Busca; vazios, a busca usa o Postgres |
| `BETTER_AUTH_SECRET` | Assina sessões. Precisa ser **igual** nos dois `.env` |
| `BETTER_AUTH_URL` | URL pública, usada nos cookies |

O script nunca sobrescreve um `.env` existente sem `-- --force`.

## Scripts

Os scripts da raiz delegam para o workspace certo, então você raramente precisa
entrar em `backend/` ou `frontend/`.

| Script | O que faz |
| --- | --- |
| `npm run dev` | Backend (Postgres) + frontend (Next) juntos |
| `npm run db:local` | Cria o banco `orcaeng` no Postgres local |
| `npm run build` | Gera o cliente Prisma e compila o frontend |
| `npm run lint` | ESLint do frontend |
| `npm run typecheck` | `tsc --noEmit` nos dois workspaces |
| `npm test` | Vitest do backend (motor de cálculo, parser, normalização) |
| `npm run db:migrate` | Cria/aplica migration em desenvolvimento |
| `npm run db:deploy` | Aplica migrations em produção |
| `npm run db:studio` | Prisma Studio |
| `npm run db:reset` | Derruba e recria o banco (destrutivo) |
| `npm run import:sinapi` | Importa uma planilha oficial |
| `npm run search:reindex` | Reindexa o Meilisearch a partir do Postgres |

## Problemas comuns

**`Can't reach database server`** — o PostgreSQL local não está no ar ou o
`DATABASE_URL` está com usuario/senha/porta errados. Confira o serviço do
Postgres no Windows e os dois `.env`.

**Busca sem resultados depois de importar** — o Meilisearch não é atualizado
pela importação. Rode `npm run search:reindex`.

**`P1012` na CLI do Prisma** — a partir do Prisma 7 a URL não vive mais no
`schema.prisma`; ela é lida em `backend/prisma.config.ts`. Verifique se o `.env`
existe na raiz.
