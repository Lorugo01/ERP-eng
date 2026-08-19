"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cadastroSchema, fieldErrors } from "@/lib/validation";

export function RegisterForm() {
  const router = useRouter();

  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErroGeral(null);

    const dados = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = cadastroSchema.safeParse(dados);

    if (!parsed.success) {
      setErros(fieldErrors(parsed.error));
      return;
    }

    setErros({});
    setEnviando(true);

    const { error } = await authClient.signUp.email({
      name: parsed.data.nome,
      email: parsed.data.email,
      password: parsed.data.senha,
    });

    if (error) {
      setErroGeral(
        error.code === "USER_ALREADY_EXISTS"
          ? "Já existe uma conta com este e-mail."
          : "Não foi possível criar a conta. Tente novamente.",
      );
      setEnviando(false);
      return;
    }

    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">Criar conta</h2>
        <p className="text-sm text-muted-foreground">
          Sua organização é criada junto e você já começa o primeiro orçamento.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field
          label="Nome"
          name="nome"
          autoComplete="name"
          placeholder="Maria Souza"
          erro={erros.nome}
          disabled={enviando}
        />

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
          autoComplete="new-password"
          dica="Mínimo de 10 caracteres."
          erro={erros.senha}
          disabled={enviando}
        />

        <Field
          label="Confirmar senha"
          name="confirmacao"
          type="password"
          autoComplete="new-password"
          erro={erros.confirmacao}
          disabled={enviando}
        />

        {erroGeral ? (
          <p role="alert" className="text-sm text-destructive">
            {erroGeral}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={enviando}>
          {enviando ? <Loader2 className="animate-spin" /> : null}
          Criar conta
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-foreground underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
