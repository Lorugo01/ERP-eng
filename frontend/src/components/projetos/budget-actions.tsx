"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { BudgetStatusName } from "@orcaeng/backend/budget/types";
import { Check, Copy, EllipsisVertical, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  alterarStatusOrcamentoAction,
  criarVersaoAction,
} from "@/app/(app)/projetos/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { rotaOrcamento } from "@/lib/routes";

const TRANSICOES: Record<BudgetStatusName, BudgetStatusName[]> = {
  RASCUNHO: ["EM_REVISAO", "APROVADO", "ARQUIVADO"],
  EM_REVISAO: ["RASCUNHO", "APROVADO", "ARQUIVADO"],
  APROVADO: ["ARQUIVADO"],
  ARQUIVADO: ["RASCUNHO"],
};

const ROTULO: Record<BudgetStatusName, string> = {
  RASCUNHO: "Voltar para rascunho",
  EM_REVISAO: "Enviar para revisão",
  APROVADO: "Aprovar",
  ARQUIVADO: "Arquivar",
};

interface BudgetActionsProps {
  budgetId: string;
  status: BudgetStatusName;
  podeVersionar: boolean;
  podeAprovar: boolean;
}

/**
 * Acoes de uma versao do orcamento.
 *
 * "Nova versao" e a alternativa oferecida quando o orcamento ja foi aprovado:
 * o aprovado nao volta a ser editavel, para que a proposta enviada ao cliente
 * continue sendo exatamente o que ele recebeu.
 */
export function BudgetActions({
  budgetId,
  status,
  podeVersionar,
  podeAprovar,
}: BudgetActionsProps) {
  const router = useRouter();
  const [pendente, iniciarTransicao] = useTransition();
  const [aberto, setAberto] = useState(false);

  function duplicar() {
    iniciarTransicao(async () => {
      const resposta = await criarVersaoAction({ budgetId });

      if (!resposta.ok || !resposta.budgetId) {
        toast.error(resposta.erro ?? "Não foi possível criar a versão.");
        return;
      }

      toast.success("Nova versão criada a partir desta.");
      router.push(rotaOrcamento(resposta.budgetId));
    });
  }

  function mudarStatus(novo: BudgetStatusName) {
    iniciarTransicao(async () => {
      const resposta = await alterarStatusOrcamentoAction({ budgetId, status: novo });

      if (!resposta.ok) {
        toast.error(resposta.erro ?? "Não foi possível alterar a situação.");
        return;
      }

      toast.success("Situação atualizada.");
      router.refresh();
    });
  }

  const opcoes = TRANSICOES[status].filter(
    (destino) => destino !== "APROVADO" || podeAprovar,
  );

  return (
    <DropdownMenu open={aberto} onOpenChange={setAberto}>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label="Ações do orçamento">
            {pendente ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <EllipsisVertical className="size-4" />
            )}
          </Button>
        }
      />

      <DropdownMenuContent align="end" className="w-56">
        {podeVersionar ? (
          <>
            <DropdownMenuItem onClick={duplicar} disabled={pendente}>
              <Copy className="size-4" />
              Nova versão a partir desta
            </DropdownMenuItem>
            {opcoes.length > 0 ? <DropdownMenuSeparator /> : null}
          </>
        ) : null}

        {opcoes.map((destino) => (
          <DropdownMenuItem
            key={destino}
            onClick={() => mudarStatus(destino)}
            disabled={pendente}
          >
            <Check className="size-4" />
            {ROTULO[destino]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
