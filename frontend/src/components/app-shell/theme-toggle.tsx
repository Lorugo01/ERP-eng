"use client";

import { useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const OPCOES = [
  { valor: "light", rotulo: "Claro", icone: Sun },
  { valor: "dark", rotulo: "Escuro", icone: Moon },
  { valor: "system", rotulo: "Sistema", icone: Monitor },
] as const;

/** O tema nunca muda por conta propria; nao ha o que assinar. */
const semAssinatura = () => () => {};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  // O tema real so e conhecido no cliente. Renderizar o icone definitivo no
  // servidor causaria divergencia de hidratacao, entao o primeiro paint usa o
  // icone neutro.
  const montado = useSyncExternalStore(
    semAssinatura,
    () => true,
    () => false,
  );

  const Icone =
    OPCOES.find((opcao) => opcao.valor === theme)?.icone ?? Monitor;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon" aria-label="Alternar tema">
            {montado ? <Icone className="size-4" /> : <Monitor className="size-4" />}
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {OPCOES.map(({ valor, rotulo, icone: OpcaoIcone }) => (
          <DropdownMenuItem key={valor} onClick={() => setTheme(valor)}>
            <OpcaoIcone className="size-4" />
            {rotulo}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
