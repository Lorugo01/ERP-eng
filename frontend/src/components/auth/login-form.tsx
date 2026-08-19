"use client";

import { useState, type FormEvent } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { fieldErrors, loginSchema } from "@/lib/validation";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroGeral(null);

    const dados = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = loginSchema.safeParse(dados);

    if (!parsed.success) {
      setErros(fieldErrors(parsed.error));
      return;
    }

    setErros({});
    setEnviando(true);

    const { error } = await authClient.signIn.email({
      email: parsed.data.email,
      password: parsed.data.senha,
    });

    if (error) {
      // Mensagem unica de proposito: distinguir "e-mail nao existe" de "senha
      // errada" permite enumerar contas cadastradas.
      setErroGeral("E-mail ou senha incorretos.");
      setEnviando(false);
      return;
    }

    // So aceita caminho interno: um "redirecionar" com URL absoluta viraria
    // um open redirect para fora do dominio.
    const solicitado = searchParams.get("redirecionar");
    const destino =
      solicitado && /^\/(?!\/)/.test(solicitado) ? solicitado : "/";

    router.push(destino as Route);
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">Entrar</h2>
        <p className="text-sm text-muted-foreground">
          Acesse seus projetos e orçamentos.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field
          label="E-mail"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="voce@engenharia.com.br"
          erro={erros.email}
          disabled={enviando}
        />

        <Field
          label="Senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          erro={erros.senha}
          disabled={enviando}
        />

        {erroGeral ? (
          <p role="alert" className="text-sm text-destructive">
            {erroGeral}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" /> : null}
          Entrar
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href="/criar-conta" className="font-medium text-foreground underline-offset-4 hover:underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
