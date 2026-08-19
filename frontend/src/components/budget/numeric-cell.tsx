"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";
import { parseNumeroDigitado } from "@/lib/format";

interface NumericCellProps {
  /** Valor canonico ("1234.56"), nao o formatado. */
  valor: string | null;
  /** Como o valor aparece quando a celula nao esta em edicao. */
  formatar: (valor: string | null) => string;
  onCommit: (novoValor: string) => void | Promise<void>;
  disabled?: boolean;
  alinhamento?: "left" | "right";
  ariaLabel: string;
}

/**
 * Celula numerica editavel.
 *
 * Comportamento pensado para quem digita a planilha inteira sem tirar a mao do
 * teclado: um clique entra em edicao, Enter confirma, Escape descarta, Tab
 * confirma e segue. Enquanto nao ha edicao, mostra o valor FORMATADO — ver
 * "R$ 1.234,56" em vez de "1234.56" e o que torna a coluna legivel.
 */
export function NumericCell({
  valor,
  formatar,
  onCommit,
  disabled,
  alinhamento = "right",
  ariaLabel,
}: NumericCellProps) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState("");
  const [invalido, setInvalido] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editando) inputRef.current?.select();
  }, [editando]);

  function iniciar() {
    if (disabled) return;
    setRascunho(valor ?? "");
    setInvalido(false);
    setEditando(true);
  }

  function confirmar() {
    const normalizado = parseNumeroDigitado(rascunho);

    if (normalizado === null) {
      // Campo vazio equivale a zero; qualquer outra coisa e erro de digitacao.
      if (rascunho.trim() === "") {
        setEditando(false);
        void onCommit("0");
        return;
      }
      setInvalido(true);
      return;
    }

    setEditando(false);
    if (normalizado !== (valor ?? "")) void onCommit(normalizado);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      confirmar();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setEditando(false);
      setInvalido(false);
    }
  }

  if (!editando) {
    return (
      <button
        type="button"
        onClick={iniciar}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "num h-full w-full truncate px-3 text-sm tabular-nums transition-colors",
          alinhamento === "right" ? "text-right" : "text-left",
          disabled
            ? "cursor-default text-muted-foreground"
            : "rounded-sm hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        )}
      >
        {formatar(valor)}
      </button>
    );
  }

  return (
    <input
      ref={inputRef}
      value={rascunho}
      inputMode="decimal"
      aria-label={ariaLabel}
      aria-invalid={invalido}
      onChange={(event) => {
        setRascunho(event.target.value);
        setInvalido(false);
      }}
      onBlur={confirmar}
      onKeyDown={handleKeyDown}
      className={cn(
        "num h-full w-full bg-background px-3 text-sm tabular-nums outline-none",
        alinhamento === "right" ? "text-right" : "text-left",
        invalido
          ? "ring-2 ring-destructive ring-inset"
          : "ring-2 ring-ring ring-inset",
      )}
    />
  );
}
