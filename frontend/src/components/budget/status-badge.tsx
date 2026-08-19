"use client";

import { Check, CircleDashed, TriangleAlert } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type ReviewStatus = "PENDENTE" | "APROVADO" | "DIVERGENTE";

export const STATUS_CONFIG = {
  PENDENTE: {
    rotulo: "Pendente",
    icone: CircleDashed,
    classe: "bg-status-pending-soft text-status-pending",
    descricao: "Ainda não revisado.",
  },
  APROVADO: {
    rotulo: "Aprovado",
    icone: Check,
    classe: "bg-status-approved-soft text-status-approved",
    descricao: "Conferido e aceito.",
  },
  DIVERGENTE: {
    rotulo: "Divergente",
    icone: TriangleAlert,
    classe: "bg-status-diverging-soft text-status-diverging",
    descricao: "Precisa de correção antes de fechar.",
  },
} as const satisfies Record<
  ReviewStatus,
  { rotulo: string; icone: typeof Check; classe: string; descricao: string }
>;

export const STATUS_ORDEM: ReviewStatus[] = ["PENDENTE", "APROVADO", "DIVERGENTE"];

export function StatusBadge({ status }: { status: ReviewStatus }) {
  const config = STATUS_CONFIG[status];
  const Icone = config.icone;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        config.classe,
      )}
    >
      <Icone className="size-3" />
      {config.rotulo}
    </span>
  );
}

interface StatusSelectProps {
  status: ReviewStatus;
  onChange: (novo: ReviewStatus) => void;
  disabled?: boolean;
}

export function StatusSelect({ status, onChange, disabled }: StatusSelectProps) {
  if (disabled) return <StatusBadge status={status} />;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button type="button" aria-label={`Situação: ${STATUS_CONFIG[status].rotulo}`}>
            <StatusBadge status={status} />
          </button>
        }
      />
      <DropdownMenuContent align="start" className="w-56">
        {STATUS_ORDEM.map((opcao) => {
          const config = STATUS_CONFIG[opcao];
          const Icone = config.icone;

          return (
            <DropdownMenuItem key={opcao} onClick={() => onChange(opcao)}>
              <Icone className="size-4" />
              <div className="flex flex-col">
                <span>{config.rotulo}</span>
                <span className="text-xs text-muted-foreground">{config.descricao}</span>
              </div>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
