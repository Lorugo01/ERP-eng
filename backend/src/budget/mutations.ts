import { toDecimal } from "../calc/decimal";
import { computeCompositionUnitCost } from "../calc/composition";
import type { CalcComposition, CalcInput } from "../calc/types";
import { prisma } from "../db";
import { recalcularEGravarTotais, type TotaisOrcamento } from "./totals";
import type { NodeKindName, ReviewStatusName } from "./types";

/**
 * Escritas do orcamento.
 *
 * Cada funcao recebe `organizationId` e o usa na clausula where para provar a
 * posse do registro. Nenhuma delas confia em id vindo do cliente sem esse
 * filtro.
 */

export class BudgetError extends Error {
  readonly code: "NAO_ENCONTRADO" | "VALOR_INVALIDO" | "ORCAMENTO_FECHADO";

  constructor(code: BudgetError["code"], message: string) {
    super(message);
    this.name = "BudgetError";
    this.code = code;
  }
}

/** Orcamento aprovado ou arquivado nao aceita edicao: crie uma nova versao. */
async function exigirOrcamentoEditavel(budgetId: string, organizationId: string) {
  const orcamento = await prisma.budget.findFirst({
    where: { id: budgetId, project: { organizationId } },
    select: { id: true, status: true, defaultReleaseId: true },
  });

  if (!orcamento) {
    throw new BudgetError("NAO_ENCONTRADO", "Orçamento não encontrado.");
  }

  if (orcamento.status === "APROVADO" || orcamento.status === "ARQUIVADO") {
    throw new BudgetError(
      "ORCAMENTO_FECHADO",
      "Este orçamento está fechado. Crie uma nova versão para editar.",
    );
  }

  return orcamento;
}

export interface AtualizarNoInput {
  nodeId: string;
  organizationId: string;
  quantity?: string | null;
  unitCost?: string | null;
  description?: string;
  unit?: string | null;
  bdiPercentOverride?: string | null;
  reviewStatus?: ReviewStatusName;
}

export interface AtualizarNoResultado {
  budgetId: string;
  totais: TotaisOrcamento;
}

export async function atualizarNo(
  input: AtualizarNoInput,
): Promise<AtualizarNoResultado> {
  const no = await prisma.budgetNode.findFirst({
    where: { id: input.nodeId, budget: { project: { organizationId: input.organizationId } } },
    select: { id: true, budgetId: true, kind: true, reviewStatus: true },
  });

  if (!no) throw new BudgetError("NAO_ENCONTRADO", "Item não encontrado.");

  await exigirOrcamentoEditavel(no.budgetId, input.organizationId);

  const dados: Record<string, unknown> = {};

  if (input.quantity !== undefined) {
    dados.quantity = input.quantity === null ? null : validarNumeroNaoNegativo(input.quantity, "quantidade");
  }
  if (input.unitCost !== undefined) {
    dados.unitCostSnapshot =
      input.unitCost === null ? null : validarNumeroNaoNegativo(input.unitCost, "custo unitário");
  }
  if (input.description !== undefined) {
    const texto = input.description.trim();
    if (!texto) throw new BudgetError("VALOR_INVALIDO", "A descrição não pode ficar vazia.");
    dados.description = texto.slice(0, 500);
  }
  if (input.unit !== undefined) {
    dados.unit = input.unit ? input.unit.trim().toUpperCase().slice(0, 12) : null;
  }
  if (input.bdiPercentOverride !== undefined) {
    dados.bdiPercentOverride =
      input.bdiPercentOverride === null
        ? null
        : validarPercentual(input.bdiPercentOverride);
  }
  if (input.reviewStatus !== undefined) {
    dados.reviewStatus = input.reviewStatus;
  }

  await prisma.$transaction(async (tx) => {
    await tx.budgetNode.update({ where: { id: no.id }, data: dados });

    // Mudanca de status vira historico: quem aprovou e quando e informacao de
    // auditoria que a equipe cobra depois.
    if (input.reviewStatus && input.reviewStatus !== no.reviewStatus) {
      await tx.revision.create({
        data: {
          nodeId: no.id,
          fromStatus: no.reviewStatus,
          toStatus: input.reviewStatus,
        },
      });
    }
  });

  return { budgetId: no.budgetId, totais: await recalcularEGravarTotais(no.budgetId) };
}

export interface InserirNoInput {
  budgetId: string;
  organizationId: string;
  parentId: string | null;
  kind: NodeKindName;
  description: string;
  unit?: string | null;
  quantity?: string | null;
  /** Quando informado, o custo unitario e calculado a partir da composicao. */
  compositionId?: string | null;
}

export async function inserirNo(input: InserirNoInput): Promise<{
  nodeId: string;
  totais: TotaisOrcamento;
}> {
  const orcamento = await exigirOrcamentoEditavel(input.budgetId, input.organizationId);

  let pai: { id: string; path: string; depth: number } | null = null;
  if (input.parentId) {
    pai = await prisma.budgetNode.findFirst({
      where: { id: input.parentId, budgetId: input.budgetId },
      select: { id: true, path: true, depth: true },
    });
    if (!pai) throw new BudgetError("NAO_ENCONTRADO", "Etapa de destino não encontrada.");
  }

  const irmaos = await prisma.budgetNode.count({
    where: { budgetId: input.budgetId, parentId: input.parentId },
  });

  const sortIndex = irmaos;
  const segmento = String(sortIndex + 1).padStart(3, "0");
  const path = pai ? `${pai.path}.${segmento}` : segmento;
  const depth = pai ? pai.depth + 1 : 0;

  let unitCost: string | null = null;
  let unit = input.unit ?? null;
  let compositionId: string | null = null;

  if (input.compositionId) {
    const calculado = await custoUnitarioDaComposicao(
      input.compositionId,
      input.budgetId,
      input.organizationId,
    );
    unitCost = calculado.unitCost;
    unit = unit ?? calculado.unit;
    compositionId = input.compositionId;
  }

  const criado = await prisma.budgetNode.create({
    data: {
      budgetId: input.budgetId,
      parentId: input.parentId,
      kind: input.kind,
      path,
      depth,
      sortIndex,
      code: codigoWbs(path),
      description: input.description.trim().slice(0, 500) || "Novo item",
      unit: unit ? unit.toUpperCase().slice(0, 12) : null,
      quantity:
        input.kind === "ITEM"
          ? validarNumeroNaoNegativo(input.quantity ?? "0", "quantidade")
          : null,
      unitCostSnapshot: unitCost,
      compositionId,
      priceReleaseId: compositionId ? orcamento.defaultReleaseId : null,
      source: compositionId ? "COMPOSITION" : "MANUAL",
    },
    select: { id: true },
  });

  return {
    nodeId: criado.id,
    totais: await recalcularEGravarTotais(input.budgetId),
  };
}

export async function removerNo(
  nodeId: string,
  organizationId: string,
): Promise<{ budgetId: string; totais: TotaisOrcamento }> {
  const no = await prisma.budgetNode.findFirst({
    where: { id: nodeId, budget: { project: { organizationId } } },
    select: { id: true, budgetId: true },
  });

  if (!no) throw new BudgetError("NAO_ENCONTRADO", "Item não encontrado.");

  await exigirOrcamentoEditavel(no.budgetId, organizationId);

  // A cascata do schema remove os filhos junto.
  await prisma.budgetNode.delete({ where: { id: no.id } });

  return { budgetId: no.budgetId, totais: await recalcularEGravarTotais(no.budgetId) };
}

/**
 * Custo unitario de uma composicao, ja com os encargos sociais do orcamento.
 *
 * Carrega a composicao e tudo que ela referencia em profundidade, uma vez, e
 * entrega ao motor de calculo. O valor devolvido e o que sera CONGELADO no
 * item: atualizacao futura da base nao muda o orcamento sem acao explicita.
 */
export async function custoUnitarioDaComposicao(
  compositionId: string,
  budgetId: string,
  organizationId: string,
): Promise<{ unitCost: string; unit: string; description: string; code: string }> {
  const orcamento = await prisma.budget.findFirst({
    where: { id: budgetId, project: { organizationId } },
    select: {
      socialChargesHorista: true,
      socialChargesMensalista: true,
      roundingMode: true,
      roundingScale: true,
      defaultReleaseId: true,
    },
  });

  if (!orcamento) throw new BudgetError("NAO_ENCONTRADO", "Orçamento não encontrado.");

  const raiz = await prisma.composition.findFirst({
    where: {
      id: compositionId,
      OR: [{ organizationId: null }, { organizationId }],
    },
    select: { id: true, code: true, description: true, unit: true },
  });

  if (!raiz) throw new BudgetError("NAO_ENCONTRADO", "Composição não encontrada.");

  const { compositions, inputs } = await carregarArvoreDeComposicao(
    compositionId,
    orcamento.defaultReleaseId,
  );

  const custo = computeCompositionUnitCost(compositionId, {
    compositions,
    inputs,
    socialCharges: {
      horista: String(orcamento.socialChargesHorista),
      mensalista: String(orcamento.socialChargesMensalista),
    },
    rounding: { mode: orcamento.roundingMode, scale: orcamento.roundingScale },
  });

  return {
    unitCost: custo.toString(),
    unit: raiz.unit,
    description: raiz.description,
    code: raiz.code,
  };
}

/**
 * Carrega composicao + subcomposicoes + insumos em largura.
 *
 * Uma consulta por nivel, em vez de uma por no: uma composicao do SINAPI pode
 * ter cinco niveis e dezenas de filhos, e o N+1 apareceria na hora de inserir
 * varios itens seguidos.
 */
async function carregarArvoreDeComposicao(
  raizId: string,
  releaseId: string | null,
): Promise<{
  compositions: Map<string, CalcComposition>;
  inputs: Map<string, CalcInput>;
}> {
  const compositions = new Map<string, CalcComposition>();
  const inputIds = new Set<string>();

  let nivel = [raizId];

  while (nivel.length > 0) {
    const itens = await prisma.compositionItem.findMany({
      where: { compositionId: { in: nivel } },
      orderBy: { sortIndex: "asc" },
      select: {
        compositionId: true,
        childInputId: true,
        childCompositionId: true,
        coefficient: true,
      },
    });

    for (const id of nivel) {
      if (!compositions.has(id)) compositions.set(id, { id, components: [] });
    }

    const proximoNivel: string[] = [];

    for (const item of itens) {
      compositions.get(item.compositionId)!.components.push({
        coefficient: String(item.coefficient),
        inputId: item.childInputId,
        compositionId: item.childCompositionId,
      });

      if (item.childInputId) inputIds.add(item.childInputId);
      if (item.childCompositionId && !compositions.has(item.childCompositionId)) {
        proximoNivel.push(item.childCompositionId);
      }
    }

    nivel = [...new Set(proximoNivel)];
  }

  const registros = await prisma.input.findMany({
    where: { id: { in: [...inputIds] } },
    select: {
      id: true,
      category: true,
      laborRegime: true,
      // Sem release definida no orcamento, cai na publicacao mais recente.
      prices: {
        where: releaseId ? { releaseId } : undefined,
        orderBy: [
          { release: { referenceYear: "desc" } },
          { release: { referenceMonth: "desc" } },
        ],
        take: 1,
        select: { value: true },
      },
    },
  });

  const inputs = new Map<string, CalcInput>(
    registros.map((registro) => [
      registro.id,
      {
        id: registro.id,
        category: registro.category,
        laborRegime: registro.laborRegime,
        unitPrice: registro.prices[0]?.value ? String(registro.prices[0]!.value) : "0",
      },
    ]),
  );

  return { compositions, inputs };
}

/** "001.003" -> "1.3" */
function codigoWbs(path: string): string {
  return path
    .split(".")
    .map((segmento) => String(Number(segmento)))
    .join(".");
}

function validarNumeroNaoNegativo(valor: string, campo: string): string {
  let numero;
  try {
    numero = toDecimal(valor);
  } catch {
    throw new BudgetError("VALOR_INVALIDO", `Valor inválido para ${campo}.`);
  }

  if (numero.isNegative()) {
    throw new BudgetError("VALOR_INVALIDO", `A ${campo} não pode ser negativa.`);
  }

  return numero.toString();
}

function validarPercentual(valor: string): string {
  let numero;
  try {
    numero = toDecimal(valor);
  } catch {
    throw new BudgetError("VALOR_INVALIDO", "Percentual de BDI inválido.");
  }

  if (numero.lessThan(-100) || numero.greaterThan(1000)) {
    throw new BudgetError("VALOR_INVALIDO", "O BDI deve ficar entre -100% e 1000%.");
  }

  return numero.toString();
}
