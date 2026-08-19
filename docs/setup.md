# Ambiente local

## Pré-requisitos

| Ferramenta | Versão | Observação |
| --- | --- | --- |
| Node.js | >= 20.11 | `engines` do `package.json` raiz |
| npm | >= 10 | O projeto usa npm workspaces |
| Docker + Compose | qualquer recente | PostgreSQL 17 e Meilisearch 1.53 |

Sem Docker é possível apontar `DATABASE_URL` para um PostgreSQL 17 já instalado.
O Meilisearch é opcional: sem ele a busca cai para consulta direta no Postgres
(veja [busca-e-filtros.md](./busca-e-filtros.md)).

## Passo a passo

```bash
# 1. Dependências de todos os workspaces
npm install

# 2. Gera o .env na raiz com segredos aleatórios de 32 bytes
npm run setup:env

# 3. Sobe PostgreSQL e Meilisearch
docker compose up -d

# 4. Cria o schema e o cliente Prisma
npm run db:migrate

# 5. Dados de amostra (composições, um projeto e um orçamento)
npm run db:seed

# 6. Aplicação em http://localhost:3000
npm run dev
```

Crie sua conta em `/criar-conta`. O primeiro login gera automaticamente uma
organização pessoal e coloca você como `owner` dela.

## Variáveis de ambiente

Um único `.env` na raiz serve os três consumidores (Prisma CLI, backend e
frontend). O `next.config.ts` e o `prisma.config.ts` carregam esse arquivo
explicitamente, então não existe `.env` duplicado dentro dos workspaces.

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Conexão do Prisma com o PostgreSQL |
| `MEILI_HOST` / `MEILI_MASTER_KEY` | Busca; ausentes, a busca roda degradada |
| `BETTER_AUTH_SECRET` | Assina sessões. Trocar invalida todas as sessões ativas |
| `BETTER_AUTH_URL` | URL pública da aplicação, usada nos cookies |

`npm run setup:env` gera `BETTER_AUTH_SECRET` e `MEILI_MASTER_KEY` aleatórios e
grava o arquivo com permissão `0600`. Ele nunca sobrescreve um `.env` existente
sem `-- --force`.

## Scripts

Os scripts da raiz delegam para o workspace certo, então você raramente precisa
entrar em `backend/` ou `frontend/`.

| Script | O que faz |
| --- | --- |
| `npm run dev` | Next.js em modo desenvolvimento |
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

**`Can't reach database server`** — o container subiu mas ainda não passou pelo
healthcheck. `docker compose ps` mostra o estado; espere ficar `healthy`.

**Busca sem resultados depois de importar** — o Meilisearch não é atualizado
pela importação. Rode `npm run search:reindex`.

**`P1012` na CLI do Prisma** — a partir do Prisma 7 a URL não vive mais no
`schema.prisma`; ela é lida em `backend/prisma.config.ts`. Verifique se o `.env`
existe na raiz.
