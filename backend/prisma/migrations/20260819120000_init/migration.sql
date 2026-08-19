-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PriceBaseKind" AS ENUM ('SINAPI', 'SICRO', 'SBC', 'ESTADUAL', 'MUNICIPAL', 'OUTRA');

-- CreateEnum
CREATE TYPE "InputCategory" AS ENUM ('MATERIAL', 'MAO_DE_OBRA', 'EQUIPAMENTO', 'SERVICO', 'TRANSPORTE', 'OUTRO');

-- CreateEnum
CREATE TYPE "LaborRegime" AS ENUM ('HORISTA', 'MENSALISTA');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('RASCUNHO', 'ATIVO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('RASCUNHO', 'EM_REVISAO', 'APROVADO', 'ARQUIVADO');

-- CreateEnum
CREATE TYPE "BdiMode" AS ENUM ('GLOBAL', 'POR_ITEM');

-- CreateEnum
CREATE TYPE "RoundingMode" AS ENUM ('HALF_UP', 'HALF_EVEN', 'DOWN', 'UP');

-- CreateEnum
CREATE TYPE "NodeKind" AS ENUM ('GROUP', 'ITEM');

-- CreateEnum
CREATE TYPE "ItemSource" AS ENUM ('COMPOSITION', 'INPUT', 'MANUAL');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('PENDENTE', 'APROVADO', 'DIVERGENTE');

-- CreateEnum
CREATE TYPE "FilterScope" AS ENUM ('ORGANIZACAO', 'PROJETO');

-- CreateTable
CREATE TABLE "user" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "userId" TEXT NOT NULL,
    "activeOrganizationId" TEXT,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "account" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "idToken" TEXT,
    "accessTokenExpiresAt" TIMESTAMP(3),
    "refreshTokenExpiresAt" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3),

    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT,
    "logo" TEXT,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT,
    "status" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "inviterId" TEXT NOT NULL,

    CONSTRAINT "invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_base" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "PriceBaseKind" NOT NULL,
    "publisher" TEXT,
    "sourceUrl" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "price_base_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_base_release" (
    "id" TEXT NOT NULL,
    "uf" CHAR(2) NOT NULL,
    "referenceYear" INTEGER NOT NULL,
    "referenceMonth" INTEGER NOT NULL,
    "desonerado" BOOLEAN NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceFileName" TEXT,
    "sourceChecksum" TEXT,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "priceBaseId" TEXT NOT NULL,

    CONSTRAINT "price_base_release_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "input" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "category" "InputCategory" NOT NULL DEFAULT 'MATERIAL',
    "laborRegime" "LaborRegime",
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "priceBaseId" TEXT,
    "organizationId" TEXT,

    CONSTRAINT "input_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "composition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "group" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "priceBaseId" TEXT,
    "organizationId" TEXT,
    "derivedFromId" TEXT,

    CONSTRAINT "composition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "composition_item" (
    "id" TEXT NOT NULL,
    "coefficient" DECIMAL(18,8) NOT NULL,
    "sortIndex" INTEGER NOT NULL DEFAULT 0,
    "compositionId" TEXT NOT NULL,
    "childInputId" TEXT,
    "childCompositionId" TEXT,

    CONSTRAINT "composition_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price" (
    "id" TEXT NOT NULL,
    "value" DECIMAL(18,6) NOT NULL,
    "releaseId" TEXT NOT NULL,
    "inputId" TEXT,
    "compositionId" TEXT,

    CONSTRAINT "price_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "client" TEXT,
    "city" TEXT,
    "uf" CHAR(2),
    "description" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'ATIVO',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,

    CONSTRAINT "project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "status" "BudgetStatus" NOT NULL DEFAULT 'RASCUNHO',
    "notes" TEXT,
    "bdiMode" "BdiMode" NOT NULL DEFAULT 'GLOBAL',
    "bdiPercent" DECIMAL(9,6) NOT NULL DEFAULT 0,
    "socialChargesHorista" DECIMAL(9,6) NOT NULL DEFAULT 0,
    "socialChargesMensalista" DECIMAL(9,6) NOT NULL DEFAULT 0,
    "roundingMode" "RoundingMode" NOT NULL DEFAULT 'HALF_UP',
    "roundingScale" INTEGER NOT NULL DEFAULT 2,
    "totalDirectCost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "totalWithBdi" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "totalsUpdatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,
    "defaultReleaseId" TEXT,
    "parentBudgetId" TEXT,
    "createdById" TEXT,

    CONSTRAINT "budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_node" (
    "id" TEXT NOT NULL,
    "kind" "NodeKind" NOT NULL,
    "path" TEXT NOT NULL,
    "sortIndex" INTEGER NOT NULL DEFAULT 0,
    "depth" INTEGER NOT NULL DEFAULT 0,
    "code" TEXT,
    "description" TEXT NOT NULL,
    "unit" TEXT,
    "quantity" DECIMAL(18,6),
    "unitCostSnapshot" DECIMAL(18,6),
    "computedTotal" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "bdiPercentOverride" DECIMAL(9,6),
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'PENDENTE',
    "source" "ItemSource" NOT NULL DEFAULT 'MANUAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "budgetId" TEXT NOT NULL,
    "parentId" TEXT,
    "compositionId" TEXT,
    "inputId" TEXT,
    "priceReleaseId" TEXT,

    CONSTRAINT "budget_node_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revision" (
    "id" TEXT NOT NULL,
    "fromStatus" "ReviewStatus",
    "toStatus" "ReviewStatus",
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nodeId" TEXT NOT NULL,
    "authorId" TEXT,

    CONSTRAINT "revision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_filter" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "FilterScope" NOT NULL DEFAULT 'ORGANIZACAO',
    "query" JSONB NOT NULL,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,

    CONSTRAINT "saved_filter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "filter_memory" (
    "id" TEXT NOT NULL,
    "query" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "projectId" TEXT,

    CONSTRAINT "filter_memory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");

-- CreateIndex
CREATE INDEX "session_userId_idx" ON "session"("userId");

-- CreateIndex
CREATE INDEX "account_userId_idx" ON "account"("userId");

-- CreateIndex
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- CreateIndex
CREATE UNIQUE INDEX "organization_slug_key" ON "organization"("slug");

-- CreateIndex
CREATE INDEX "member_userId_idx" ON "member"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");

-- CreateIndex
CREATE INDEX "invitation_organizationId_idx" ON "invitation"("organizationId");

-- CreateIndex
CREATE INDEX "invitation_email_idx" ON "invitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "price_base_slug_key" ON "price_base"("slug");

-- CreateIndex
CREATE INDEX "price_base_release_priceBaseId_referenceYear_referenceMonth_idx" ON "price_base_release"("priceBaseId", "referenceYear", "referenceMonth");

-- CreateIndex
CREATE UNIQUE INDEX "price_base_release_priceBaseId_uf_referenceYear_referenceMo_key" ON "price_base_release"("priceBaseId", "uf", "referenceYear", "referenceMonth", "desonerado");

-- CreateIndex
CREATE INDEX "input_code_idx" ON "input"("code");

-- CreateIndex
CREATE INDEX "input_category_idx" ON "input"("category");

-- CreateIndex
CREATE UNIQUE INDEX "input_priceBaseId_code_key" ON "input"("priceBaseId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "input_organizationId_code_key" ON "input"("organizationId", "code");

-- CreateIndex
CREATE INDEX "composition_code_idx" ON "composition"("code");

-- CreateIndex
CREATE INDEX "composition_group_idx" ON "composition"("group");

-- CreateIndex
CREATE UNIQUE INDEX "composition_priceBaseId_code_key" ON "composition"("priceBaseId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "composition_organizationId_code_key" ON "composition"("organizationId", "code");

-- CreateIndex
CREATE INDEX "composition_item_compositionId_idx" ON "composition_item"("compositionId");

-- CreateIndex
CREATE INDEX "composition_item_childInputId_idx" ON "composition_item"("childInputId");

-- CreateIndex
CREATE INDEX "composition_item_childCompositionId_idx" ON "composition_item"("childCompositionId");

-- CreateIndex
CREATE INDEX "price_releaseId_idx" ON "price"("releaseId");

-- CreateIndex
CREATE UNIQUE INDEX "price_releaseId_inputId_key" ON "price"("releaseId", "inputId");

-- CreateIndex
CREATE UNIQUE INDEX "price_releaseId_compositionId_key" ON "price"("releaseId", "compositionId");

-- CreateIndex
CREATE INDEX "project_organizationId_status_idx" ON "project"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "project_organizationId_code_key" ON "project"("organizationId", "code");

-- CreateIndex
CREATE INDEX "budget_projectId_idx" ON "budget"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "budget_projectId_version_key" ON "budget"("projectId", "version");

-- CreateIndex
CREATE INDEX "budget_node_budgetId_path_idx" ON "budget_node"("budgetId", "path");

-- CreateIndex
CREATE INDEX "budget_node_budgetId_parentId_idx" ON "budget_node"("budgetId", "parentId");

-- CreateIndex
CREATE INDEX "budget_node_budgetId_reviewStatus_idx" ON "budget_node"("budgetId", "reviewStatus");

-- CreateIndex
CREATE INDEX "revision_nodeId_createdAt_idx" ON "revision"("nodeId", "createdAt");

-- CreateIndex
CREATE INDEX "saved_filter_organizationId_isShared_idx" ON "saved_filter"("organizationId", "isShared");

-- CreateIndex
CREATE UNIQUE INDEX "saved_filter_userId_name_key" ON "saved_filter"("userId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "filter_memory_userId_budgetId_key" ON "filter_memory"("userId", "budgetId");

-- CreateIndex
CREATE INDEX "audit_log_organizationId_createdAt_idx" ON "audit_log"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_log_entity_entityId_idx" ON "audit_log"("entity", "entityId");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "account" ADD CONSTRAINT "account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member" ADD CONSTRAINT "member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_base_release" ADD CONSTRAINT "price_base_release_priceBaseId_fkey" FOREIGN KEY ("priceBaseId") REFERENCES "price_base"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "input" ADD CONSTRAINT "input_priceBaseId_fkey" FOREIGN KEY ("priceBaseId") REFERENCES "price_base"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "input" ADD CONSTRAINT "input_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition" ADD CONSTRAINT "composition_priceBaseId_fkey" FOREIGN KEY ("priceBaseId") REFERENCES "price_base"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition" ADD CONSTRAINT "composition_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition" ADD CONSTRAINT "composition_derivedFromId_fkey" FOREIGN KEY ("derivedFromId") REFERENCES "composition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition_item" ADD CONSTRAINT "composition_item_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "composition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition_item" ADD CONSTRAINT "composition_item_childInputId_fkey" FOREIGN KEY ("childInputId") REFERENCES "input"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "composition_item" ADD CONSTRAINT "composition_item_childCompositionId_fkey" FOREIGN KEY ("childCompositionId") REFERENCES "composition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price" ADD CONSTRAINT "price_releaseId_fkey" FOREIGN KEY ("releaseId") REFERENCES "price_base_release"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price" ADD CONSTRAINT "price_inputId_fkey" FOREIGN KEY ("inputId") REFERENCES "input"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price" ADD CONSTRAINT "price_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "composition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project" ADD CONSTRAINT "project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_defaultReleaseId_fkey" FOREIGN KEY ("defaultReleaseId") REFERENCES "price_base_release"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_parentBudgetId_fkey" FOREIGN KEY ("parentBudgetId") REFERENCES "budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget" ADD CONSTRAINT "budget_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_node" ADD CONSTRAINT "budget_node_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budget"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_node" ADD CONSTRAINT "budget_node_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "budget_node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_node" ADD CONSTRAINT "budget_node_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "composition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_node" ADD CONSTRAINT "budget_node_inputId_fkey" FOREIGN KEY ("inputId") REFERENCES "input"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_node" ADD CONSTRAINT "budget_node_priceReleaseId_fkey" FOREIGN KEY ("priceReleaseId") REFERENCES "price_base_release"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision" ADD CONSTRAINT "revision_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "budget_node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision" ADD CONSTRAINT "revision_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filter" ADD CONSTRAINT "saved_filter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filter" ADD CONSTRAINT "saved_filter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_filter" ADD CONSTRAINT "saved_filter_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filter_memory" ADD CONSTRAINT "filter_memory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filter_memory" ADD CONSTRAINT "filter_memory_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "budget"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filter_memory" ADD CONSTRAINT "filter_memory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
