import type { BudgetDTO, BudgetNodeDTO } from "@orcaeng/backend/budget/types";
import type { CalcNode } from "@orcaeng/backend/calc";

/**
 * Transformacoes puras da arvore do orcamento.
 *
 * Ficam fora do componente porque nao dependem de React e sao o miolo do
 * comportamento da tela: quais linhas aparecem, em que ordem, e o que entra no
 * motor de calculo.
 */

export interface LinhaArvore {
  no: BudgetNodeDTO;
  /** Nivel de indentacao ja considerando a arvore visivel. */
  nivel: number;
  temFilhos: boolean;
  expandido: boolean;
  /** true quando a linha so aparece por ser ancestral de um resultado. */
  contexto: boolean;
}

export function paraCalcNode(no: BudgetNodeDTO): CalcNode {
  return {
    id: no.id,
    parentId: no.parentId,
    kind: no.kind,
    sortIndex: no.sortIndex,
    quantity: no.quantity,
    unitCost: no.unitCost,
    bdiPercentOverride: no.bdiPercentOverride,
  };
}

export function configDeCalculo(orcamento: BudgetDTO) {
  return {
    bdiMode: orcamento.bdiMode,
    bdiPercent: orcamento.bdiPercent,
    rounding: {
      mode: orcamento.roundingMode,
      scale: orcamento.roundingScale,
    },
  } as const;
}

/**
 * Achata a arvore respeitando colapso e filtro.
 *
 * Com filtro ativo, os ancestrais de um resultado entram como linha de
 * contexto: mostrar "Concretagem de sapatas" sem dizer que ela esta dentro de
 * "Fundacoes" tira do orcamentista a nocao de onde o item vive.
 *
 * Os nos ja chegam ordenados por `path`, entao um filho sempre vem depois do
 * pai — o que permite decidir visibilidade em uma unica passada.
 */
export function achatarArvore(
  nos: readonly BudgetNodeDTO[],
  expandidos: ReadonlySet<string>,
  filtro?: (no: BudgetNodeDTO) => boolean,
): LinhaArvore[] {
  const filhosPorPai = new Map<string | null, number>();
  for (const no of nos) {
    filhosPorPai.set(no.parentId, (filhosPorPai.get(no.parentId) ?? 0) + 1);
  }

  const correspondem = filtro ? new Set(nos.filter(filtro).map((no) => no.id)) : null;

  // Ancestrais dos resultados precisam aparecer para dar contexto.
  const contexto = new Set<string>();
  if (correspondem) {
    const porId = new Map(nos.map((no) => [no.id, no]));
    for (const id of correspondem) {
      let pai = porId.get(id)?.parentId ?? null;
      while (pai && !correspondem.has(pai) && !contexto.has(pai)) {
        contexto.add(pai);
        pai = porId.get(pai)?.parentId ?? null;
      }
    }
  }

  const linhas: LinhaArvore[] = [];
  const ocultos = new Set<string>();
  const nivelPorId = new Map<string, number>();

  for (const no of nos) {
    if (no.parentId && ocultos.has(no.parentId)) {
      ocultos.add(no.id);
      continue;
    }

    const visivel = !correspondem || correspondem.has(no.id) || contexto.has(no.id);
    if (!visivel) {
      ocultos.add(no.id);
      continue;
    }

    const nivel = no.parentId ? (nivelPorId.get(no.parentId) ?? 0) + 1 : 0;
    nivelPorId.set(no.id, nivel);

    const temFilhos = (filhosPorPai.get(no.id) ?? 0) > 0;
    // Com filtro ativo tudo abre: colapsar esconderia o resultado da busca.
    const expandido = correspondem ? true : expandidos.has(no.id);

    linhas.push({
      no,
      nivel,
      temFilhos,
      expandido,
      contexto: Boolean(correspondem && !correspondem.has(no.id)),
    });

    if (temFilhos && !expandido) ocultos.add(no.id);
  }

  return linhas;
}

/** Ids de todos os grupos, para o estado inicial "tudo aberto". */
export function idsDeGrupos(nos: readonly BudgetNodeDTO[]): Set<string> {
  return new Set(nos.filter((no) => no.kind === "GROUP").map((no) => no.id));
}

export interface ContagemStatus {
  PENDENTE: number;
  APROVADO: number;
  DIVERGENTE: number;
  total: number;
}

export function contarStatus(nos: readonly BudgetNodeDTO[]): ContagemStatus {
  const contagem: ContagemStatus = {
    PENDENTE: 0,
    APROVADO: 0,
    DIVERGENTE: 0,
    total: 0,
  };

  for (const no of nos) {
    if (no.kind !== "ITEM") continue;
    contagem[no.reviewStatus] += 1;
    contagem.total += 1;
  }

  return contagem;
}
