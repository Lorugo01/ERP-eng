/**
 * Seed de amostra.
 *
 * Objetivo: deixar o app navegavel antes de voce ter a planilha oficial em
 * maos. Os codigos e valores imitam o formato do SINAPI, mas sao FICTICIOS e
 * nao devem ser usados em orcamento real.
 *
 * Rodar: npm run db:seed
 *
 * O seed e idempotente: cria (ou atualiza) usuarios de demonstracao, a
 * organizacao e o projeto de exemplo.
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { hashPassword } from "better-auth/crypto";
import { config as loadEnv } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";
import { computeBudgetTotals, computeCompositionUnitCost } from "../src/calc/index";

loadEnv({ path: resolve(import.meta.dirname, "../.env"), quiet: true });
loadEnv({ path: resolve(import.meta.dirname, "../../.env"), quiet: true });

// Cliente proprio do CLI: `src/db.ts` importa `server-only` e nao roda fora do Next.
const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL ausente. Rode `npm run setup:env` na raiz.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
  log: ["error"],
});

type CategoriaInsumo =
  | "MATERIAL"
  | "MAO_DE_OBRA"
  | "EQUIPAMENTO"
  | "SERVICO"
  | "TRANSPORTE"
  | "OUTRO";

interface InsumoSeed {
  code: string;
  description: string;
  unit: string;
  category: CategoriaInsumo;
  laborRegime?: "HORISTA" | "MENSALISTA";
  price: string;
}

const INSUMOS: InsumoSeed[] = [
  {
    code: "00001379",
    description: "CIMENTO PORTLAND COMPOSTO CP II-32",
    unit: "KG",
    category: "MATERIAL",
    price: "0.72",
  },
  {
    code: "00000370",
    description: "AREIA MEDIA - POSTO JAZIDA/FORNECEDOR",
    unit: "M3",
    category: "MATERIAL",
    price: "92.00",
  },
  {
    code: "00034557",
    description: "BLOCO CERAMICO DE VEDACAO 9 X 19 X 39 CM",
    unit: "UN",
    category: "MATERIAL",
    price: "2.15",
  },
  {
    code: "00001525",
    description: "CONCRETO USINADO BOMBEAVEL FCK = 25 MPA",
    unit: "M3",
    category: "MATERIAL",
    price: "489.00",
  },
  {
    code: "00004720",
    description: "ACO CA-50, 10,0 MM, VERGALHAO",
    unit: "KG",
    category: "MATERIAL",
    price: "8.94",
  },
  {
    code: "00007258",
    description: "PEDREIRO COM ENCARGOS COMPLEMENTARES",
    unit: "H",
    category: "MAO_DE_OBRA",
    laborRegime: "HORISTA",
    price: "24.53",
  },
  {
    code: "00006111",
    description: "SERVENTE COM ENCARGOS COMPLEMENTARES",
    unit: "H",
    category: "MAO_DE_OBRA",
    laborRegime: "HORISTA",
    price: "19.28",
  },
  {
    code: "00043130",
    description: "BETONEIRA CAPACIDADE NOMINAL 400 L",
    unit: "CHP",
    category: "EQUIPAMENTO",
    price: "3.21",
  },
];

interface ComposicaoSeed {
  code: string;
  description: string;
  unit: string;
  group: string;
  componentes: Array<{
    coefficient: string;
    insumo?: string;
    composicao?: string;
  }>;
}

const COMPOSICOES: ComposicaoSeed[] = [
  {
    code: "87292",
    description: "ARGAMASSA TRACO 1:3 (CIMENTO E AREIA MEDIA), PREPARO MECANICO",
    unit: "M3",
    group: "SERVICOS PRELIMINARES",
    componentes: [
      { coefficient: "440", insumo: "00001379" },
      { coefficient: "1.05", insumo: "00000370" },
      { coefficient: "0.51", insumo: "00043130" },
      { coefficient: "4.4", insumo: "00006111" },
    ],
  },
  {
    // Usa a argamassa como subcomposicao: exercita a recursao do motor.
    code: "103324",
    description: "ALVENARIA DE VEDACAO DE BLOCOS CERAMICOS 9 X 19 X 39 CM",
    unit: "M2",
    group: "PAREDES E PAINEIS",
    componentes: [
      { coefficient: "26.6", insumo: "00034557" },
      { coefficient: "0.0091", composicao: "87292" },
      { coefficient: "0.72", insumo: "00007258" },
      { coefficient: "0.36", insumo: "00006111" },
    ],
  },
  {
    code: "96545",
    description: "CONCRETAGEM DE SAPATAS, FCK 25 MPA, COM LANCAMENTO E ADENSAMENTO",
    unit: "M3",
    group: "FUNDACOES E ESTRUTURAS",
    componentes: [
      { coefficient: "1.05", insumo: "00001525" },
      { coefficient: "0.5", insumo: "00007258" },
      { coefficient: "1", insumo: "00006111" },
    ],
  },
  {
    code: "92759",
    description: "ARMACAO DE ESTRUTURA DE CONCRETO ARMADO, ACO CA-50 10,0 MM",
    unit: "KG",
    group: "FUNDACOES E ESTRUTURAS",
    componentes: [
      { coefficient: "1.1", insumo: "00004720" },
      { coefficient: "0.05", insumo: "00007258" },
      { coefficient: "0.05", insumo: "00006111" },
    ],
  },
];

const ENCARGOS = { horista: "114.5", mensalista: "79.4" };
const BDI = "25";

/** Issuer sintetico do Better Auth para e-mail + senha. */
const ISSUER_CREDENTIAL = "local:credential";

const ORGANIZACAO_SEED = {
  slug: "escritorio-exemplo",
  name: "Escritório Exemplo",
};

/**
 * Contas locais apenas. Senha >= 10 caracteres (regra do Better Auth).
 * Nao use esses valores em producao.
 */
const USUARIOS_SEED = [
  {
    email: "admin@orcaeng.local",
    name: "Administrador",
    senha: "orcaeng-admin",
    role: "owner",
  },
  {
    email: "exemplo@orcaeng.local",
    name: "Orçamentista Exemplo",
    senha: "orcaeng-exemplo",
    role: "orcamentista",
  },
] as const;

async function main() {
  console.log("Seed de amostra (dados fictícios, não use em orçamento real).\n");

  const base = await prisma.priceBase.upsert({
    where: { slug: "sinapi" },
    update: {},
    create: {
      slug: "sinapi",
      name: "SINAPI",
      kind: "SINAPI",
      publisher: "Caixa Econômica Federal / IBGE",
      sourceUrl: "https://www.caixa.gov.br/site/paginas/downloads.aspx",
      description:
        "Sistema Nacional de Pesquisa de Custos e Índices da Construção Civil.",
    },
  });

  const release = await prisma.priceBaseRelease.upsert({
    where: {
      priceBaseId_uf_referenceYear_referenceMonth_desonerado: {
        priceBaseId: base.id,
        uf: "SP",
        referenceYear: 2026,
        referenceMonth: 7,
        desonerado: false,
      },
    },
    update: {},
    create: {
      priceBaseId: base.id,
      uf: "SP",
      referenceYear: 2026,
      referenceMonth: 7,
      desonerado: false,
      sourceFileName: "seed-amostra",
    },
  });

  const idsInsumo = new Map<string, string>();
  for (const insumo of INSUMOS) {
    const registro = await prisma.input.upsert({
      where: { priceBaseId_code: { priceBaseId: base.id, code: insumo.code } },
      update: {
        description: insumo.description,
        unit: insumo.unit,
        category: insumo.category,
        laborRegime: insumo.laborRegime ?? null,
      },
      create: {
        code: insumo.code,
        description: insumo.description,
        unit: insumo.unit,
        category: insumo.category,
        laborRegime: insumo.laborRegime ?? null,
        priceBaseId: base.id,
      },
    });

    idsInsumo.set(insumo.code, registro.id);

    await prisma.price.upsert({
      where: { releaseId_inputId: { releaseId: release.id, inputId: registro.id } },
      update: { value: insumo.price },
      create: { releaseId: release.id, inputId: registro.id, value: insumo.price },
    });
  }

  const idsComposicao = new Map<string, string>();
  for (const composicao of COMPOSICOES) {
    const registro = await prisma.composition.upsert({
      where: { priceBaseId_code: { priceBaseId: base.id, code: composicao.code } },
      update: {
        description: composicao.description,
        unit: composicao.unit,
        group: composicao.group,
      },
      create: {
        code: composicao.code,
        description: composicao.description,
        unit: composicao.unit,
        group: composicao.group,
        priceBaseId: base.id,
      },
    });

    idsComposicao.set(composicao.code, registro.id);
  }

  for (const composicao of COMPOSICOES) {
    const compositionId = idsComposicao.get(composicao.code)!;

    await prisma.compositionItem.deleteMany({ where: { compositionId } });
    await prisma.compositionItem.createMany({
      data: composicao.componentes.map((componente, indice) => ({
        compositionId,
        childInputId: componente.insumo ? idsInsumo.get(componente.insumo)! : null,
        childCompositionId: componente.composicao
          ? idsComposicao.get(componente.composicao)!
          : null,
        coefficient: componente.coefficient,
        sortIndex: indice,
      })),
    });
  }

  // Custo unitario pelo mesmo motor que a aplicacao usa: o seed nao pode
  // gravar um numero que o sistema recalcularia diferente.
  const mapaCalculo = montarMapaDeCalculo(idsInsumo, idsComposicao);
  const custos = new Map<string, string>();

  for (const composicao of COMPOSICOES) {
    const id = idsComposicao.get(composicao.code)!;
    const custo = computeCompositionUnitCost(id, {
      ...mapaCalculo,
      socialCharges: ENCARGOS,
    });

    custos.set(composicao.code, custo.toString());

    await prisma.price.upsert({
      where: { releaseId_compositionId: { releaseId: release.id, compositionId: id } },
      update: { value: custo.toString() },
      create: { releaseId: release.id, compositionId: id, value: custo.toString() },
    });
  }

  await prisma.priceBaseRelease.update({
    where: { id: release.id },
    data: { itemCount: INSUMOS.length + COMPOSICOES.length },
  });

  console.log(`Base ${base.name} · SP · 07/2026 · não desonerado`);
  console.log(`  ${INSUMOS.length} insumos, ${COMPOSICOES.length} composições`);
  for (const composicao of COMPOSICOES) {
    console.log(
      `  ${composicao.code} ${composicao.unit.padEnd(3)} R$ ${custos.get(composicao.code)}`,
    );
  }

  const { organizacao, admin } = await garantirUsuariosDemonstracao();
  await criarProjetoDemonstracao(
    organizacao.id,
    organizacao.name,
    admin.id,
    release.id,
    idsComposicao,
    custos,
  );

  console.log("\nContas de demonstração (só ambiente local):");
  for (const usuario of USUARIOS_SEED) {
    console.log(`  ${usuario.email}  senha ${usuario.senha}  (${usuario.role})`);
  }
  console.log("\nSeed concluído.");
}

async function garantirUsuariosDemonstracao() {
  const organizacao = await prisma.organization.upsert({
    where: { slug: ORGANIZACAO_SEED.slug },
    update: { name: ORGANIZACAO_SEED.name },
    create: {
      id: randomUUID(),
      slug: ORGANIZACAO_SEED.slug,
      name: ORGANIZACAO_SEED.name,
    },
  });

  let adminId: string | null = null;

  for (const usuario of USUARIOS_SEED) {
    const senhaHash = await hashPassword(usuario.senha);
    const existente = await prisma.user.findUnique({
      where: { email: usuario.email },
    });

    const user = existente
      ? await prisma.user.update({
          where: { id: existente.id },
          data: { name: usuario.name, emailVerified: true },
        })
      : await prisma.user.create({
          data: {
            id: randomUUID(),
            name: usuario.name,
            email: usuario.email,
            emailVerified: true,
          },
        });

    const conta = await prisma.account.findFirst({
      where: {
        userId: user.id,
        providerId: "credential",
        issuer: ISSUER_CREDENTIAL,
      },
    });

    if (conta) {
      await prisma.account.update({
        where: { id: conta.id },
        data: { password: senhaHash, accountId: user.id },
      });
    } else {
      await prisma.account.create({
        data: {
          id: randomUUID(),
          issuer: ISSUER_CREDENTIAL,
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: senhaHash,
        },
      });
    }

    await prisma.member.upsert({
      where: {
        organizationId_userId: {
          organizationId: organizacao.id,
          userId: user.id,
        },
      },
      update: { role: usuario.role },
      create: {
        id: randomUUID(),
        organizationId: organizacao.id,
        userId: user.id,
        role: usuario.role,
      },
    });

    if (usuario.role === "owner") {
      adminId = user.id;
    }
  }

  if (!adminId) {
    throw new Error("Seed sem usuario owner — confira USUARIOS_SEED.");
  }

  return { organizacao, admin: { id: adminId } };
}

/** Monta os mapas que o motor de calculo espera, sem tocar no banco de novo. */
function montarMapaDeCalculo(
  idsInsumo: ReadonlyMap<string, string>,
  idsComposicao: ReadonlyMap<string, string>,
) {
  const inputs = new Map(
    INSUMOS.map((insumo) => [
      idsInsumo.get(insumo.code)!,
      {
        id: idsInsumo.get(insumo.code)!,
        category: insumo.category,
        laborRegime: insumo.laborRegime ?? null,
        unitPrice: insumo.price,
      },
    ]),
  );

  const compositions = new Map(
    COMPOSICOES.map((composicao) => [
      idsComposicao.get(composicao.code)!,
      {
        id: idsComposicao.get(composicao.code)!,
        components: composicao.componentes.map((componente) => ({
          coefficient: componente.coefficient,
          inputId: componente.insumo ? idsInsumo.get(componente.insumo)! : null,
          compositionId: componente.composicao
            ? idsComposicao.get(componente.composicao)!
            : null,
        })),
      },
    ]),
  );

  return { inputs, compositions };
}

interface NoSeed {
  code: string;
  description: string;
  unit?: string;
  quantity?: string;
  composicao?: string;
  filhos?: NoSeed[];
}

const ESTRUTURA: NoSeed[] = [
  {
    code: "1",
    description: "Serviços preliminares",
    filhos: [
      {
        code: "1.1",
        description: "Argamassa para chapisco e assentamento",
        unit: "M3",
        quantity: "8",
        composicao: "87292",
      },
    ],
  },
  {
    code: "2",
    description: "Fundações e estrutura",
    filhos: [
      {
        code: "2.1",
        description: "Concretagem de sapatas",
        unit: "M3",
        quantity: "42.5",
        composicao: "96545",
      },
      {
        code: "2.2",
        description: "Armação CA-50 10,0 mm",
        unit: "KG",
        quantity: "1850",
        composicao: "92759",
      },
    ],
  },
  {
    code: "3",
    description: "Paredes e painéis",
    filhos: [
      {
        code: "3.1",
        description: "Alvenaria de vedação",
        unit: "M2",
        quantity: "620",
        composicao: "103324",
      },
    ],
  },
];

async function criarProjetoDemonstracao(
  organizationId: string,
  organizationName: string,
  createdById: string,
  releaseId: string,
  idsComposicao: ReadonlyMap<string, string>,
  custos: ReadonlyMap<string, string>,
) {
  const existente = await prisma.project.findFirst({
    where: { organizationId, code: "DEMO-001" },
  });

  if (existente) {
    console.log(`\nProjeto de demonstração já existe (${existente.name}).`);
    return;
  }

  const projeto = await prisma.project.create({
    data: {
      organizationId,
      createdById,
      code: "DEMO-001",
      name: "Residência unifamiliar — exemplo",
      client: "Cliente Exemplo Ltda.",
      city: "Campinas",
      uf: "SP",
      description:
        "Projeto de demonstração criado pelo seed para você explorar a árvore de orçamento e os filtros.",
    },
  });

  const orcamento = await prisma.budget.create({
    data: {
      projectId: projeto.id,
      version: 1,
      name: "Orçamento base",
      status: "RASCUNHO",
      bdiMode: "GLOBAL",
      bdiPercent: BDI,
      socialChargesHorista: ENCARGOS.horista,
      socialChargesMensalista: ENCARGOS.mensalista,
      defaultReleaseId: releaseId,
    },
  });

  const nos: Array<{
    id: string;
    parentId: string | null;
    kind: "GROUP" | "ITEM";
    quantity: string | null;
    unitCost: string | null;
    sortIndex: number;
  }> = [];

  let ordemRaiz = 0;
  for (const grupo of ESTRUTURA) {
    const registroGrupo = await prisma.budgetNode.create({
      data: {
        budgetId: orcamento.id,
        kind: "GROUP",
        path: String(ordemRaiz + 1).padStart(3, "0"),
        depth: 0,
        sortIndex: ordemRaiz,
        code: grupo.code,
        description: grupo.description,
        source: "MANUAL",
      },
    });

    nos.push({
      id: registroGrupo.id,
      parentId: null,
      kind: "GROUP",
      quantity: null,
      unitCost: null,
      sortIndex: ordemRaiz,
    });

    let ordemFilho = 0;
    for (const item of grupo.filhos ?? []) {
      const compositionId = item.composicao ? idsComposicao.get(item.composicao)! : null;
      const unitCost = item.composicao ? custos.get(item.composicao)! : "0";

      const registroItem = await prisma.budgetNode.create({
        data: {
          budgetId: orcamento.id,
          parentId: registroGrupo.id,
          kind: "ITEM",
          path: `${registroGrupo.path}.${String(ordemFilho + 1).padStart(3, "0")}`,
          depth: 1,
          sortIndex: ordemFilho,
          code: item.code,
          description: item.description,
          unit: item.unit ?? null,
          quantity: item.quantity ?? "0",
          unitCostSnapshot: unitCost,
          compositionId,
          priceReleaseId: releaseId,
          source: compositionId ? "COMPOSITION" : "MANUAL",
        },
      });

      nos.push({
        id: registroItem.id,
        parentId: registroGrupo.id,
        kind: "ITEM",
        quantity: item.quantity ?? "0",
        unitCost,
        sortIndex: ordemFilho,
      });

      ordemFilho += 1;
    }

    ordemRaiz += 1;
  }

  const totais = computeBudgetTotals(nos, { bdiMode: "GLOBAL", bdiPercent: BDI });

  for (const [nodeId, total] of totais.nodes) {
    await prisma.budgetNode.update({
      where: { id: nodeId },
      data: { computedTotal: total.directTotal },
    });
  }

  await prisma.budget.update({
    where: { id: orcamento.id },
    data: {
      totalDirectCost: totais.totalDirectCost,
      totalWithBdi: totais.totalWithBdi,
      totalsUpdatedAt: new Date(),
    },
  });

  console.log(`\nProjeto de demonstração criado em "${organizationName}":`);
  console.log(`  ${projeto.name} · orçamento v${orcamento.version}`);
  console.log(`  custo direto R$ ${totais.totalDirectCost}`);
  console.log(`  com BDI ${BDI}% R$ ${totais.totalWithBdi}`);
}

main()
  .catch((error: unknown) => {
    console.error("Falha no seed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
