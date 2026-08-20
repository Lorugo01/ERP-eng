-- Better Auth 1.7 grava `issuer` em toda Account (ex.: local:credential).
-- DEFAULT so para linhas ja existentes; em seguida o default e removido.

ALTER TABLE "account" ADD COLUMN "issuer" TEXT NOT NULL DEFAULT 'local:credential';

ALTER TABLE "account" ALTER COLUMN "issuer" DROP DEFAULT;

CREATE UNIQUE INDEX "account_issuer_accountId_key" ON "account"("issuer", "accountId");
