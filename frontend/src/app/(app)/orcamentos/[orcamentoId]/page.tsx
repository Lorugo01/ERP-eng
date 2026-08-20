import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { can } from "@orcaeng/backend/auth/access";
import { carregarOrcamento } from "@orcaeng/backend/budget";
import {
  listarFiltrosSalvos,
  recuperarFiltroLembrado,
} from "@orcaeng/backend/filters";

import { BudgetWorkspace } from "@/components/budget/budget-workspace";
import { requireContext } from "@/lib/session";

interface PageProps {
  params: Promise<{ orcamentoId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { orcamentoId } = await params;
  const contexto = await requireContext();
  const orcamento = await carregarOrcamento(orcamentoId, contexto.organizationId);

  return { title: orcamento ? `${orcamento.project.name} · v${orcamento.version}` : "Orçamento" };
}

export default async function OrcamentoPage({ params }: PageProps) {
  const { orcamentoId } = await params;
  const contexto = await requireContext();

  const orcamento = await carregarOrcamento(orcamentoId, contexto.organizationId);
  // carregarOrcamento ja filtra pela organizacao: id de outra empresa cai aqui
  // como 404, sem revelar que o registro existe.
  if (!orcamento) notFound();

  const [filtroLembrado, filtrosSalvos] = await Promise.all([
    recuperarFiltroLembrado({ userId: contexto.userId, budgetId: orcamento.id }),
    listarFiltrosSalvos({
      organizationId: contexto.organizationId,
      userId: contexto.userId,
      projectId: orcamento.project.id,
    }),
  ]);

  const podeEditar =
    can(contexto.role, "orcamento", "atualizar") &&
    orcamento.status !== "APROVADO" &&
    orcamento.status !== "ARQUIVADO";

  return (
    <BudgetWorkspace
      orcamento={orcamento}
      podeEditar={podeEditar}
      filtroLembrado={filtroLembrado}
      filtrosSalvos={filtrosSalvos}
    />
  );
}
