"use client";

import { useId, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldProps extends Omit<ComponentProps<typeof Input>, "id"> {
  label: string;
  erro?: string;
  dica?: string;
}

/**
 * Campo de formulario com rotulo, dica e erro ja ligados por aria-describedby.
 * Centralizar isso evita que cada formulario reimplemente acessibilidade.
 */
export function Field({ label, erro, dica, className, ...props }: FieldProps) {
  const id = useId();
  const erroId = `${id}-erro`;
  const dicaId = `${id}-dica`;

  const descritores = [erro ? erroId : null, dica ? dicaId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={Boolean(erro)}
        aria-describedby={descritores || undefined}
        className={cn(erro && "border-destructive", className)}
        {...props}
      />
      {dica && !erro ? (
        <p id={dicaId} className="text-xs text-muted-foreground">
          {dica}
        </p>
      ) : null}
      {erro ? (
        <p id={erroId} role="alert" className="text-xs text-destructive">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
