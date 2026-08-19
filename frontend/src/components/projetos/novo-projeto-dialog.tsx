"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { criarProjetoAction } from "@/app/(app)/projetos/actions";
import { Field } from "@/components/auth/field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { rotaOrcamento } from "@/lib/routes";

/**
 * Criacao de projeto.
 *
 * Apenas o nome e obrigatorio: cliente, cidade e codigo podem ser preenchidos
 * depois. Pedir tudo de uma vez atrasa quem so quer comecar a orcar.
 */
export function NovoProjetoDialog({ rotulo = "Novo projeto" }: { rotulo?: string }) {
  const router = useRouter();

  const [aberto, setAberto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErro(null);
    setEnviando(true);

    const dados = new FormData(event.currentTarget);
    const resposta = await criarProjetoAction({
      name: String(dados.get("name") ?? ""),
      client: String(dados.get("client") ?? ""),
      city: String(dados.get("city") ?? ""),
      uf: String(dados.get("uf") ?? ""),
      code: String(dados.get("code") ?? ""),
    });

    setEnviando(false);

    if (!resposta.ok || !resposta.budgetId) {
      setErro(resposta.erro ?? "Não foi possível criar o projeto.");
      return;
    }

    setAberto(false);
    toast.success("Projeto criado. A versão 1 já está pronta.");
    router.push(rotaOrcamento(resposta.budgetId));
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger
        render={
          <Button size="sm">
            <Plus className="size-4" />
            {rotulo}
          </Button>
        }
      />

      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Novo projeto</DialogTitle>
          <DialogDescription>
            O projeto nasce com a versão 1 do orçamento, pronta para receber etapas.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field
            label="Nome do projeto"
            name="name"
            required
            autoFocus
            maxLength={160}
            placeholder="Residencial Alvorada — Bloco A"
          />

          <Field
            label="Cliente"
            name="client"
            maxLength={160}
            placeholder="Construtora Exemplo Ltda."
          />

          <div className="flex gap-3">
            <div className="flex-1">
              <Field label="Cidade" name="city" maxLength={80} placeholder="Belo Horizonte" />
            </div>
            <div className="w-20">
              <Field label="UF" name="uf" maxLength={2} placeholder="MG" />
            </div>
          </div>

          <Field
            label="Código interno"
            name="code"
            maxLength={40}
            placeholder="OBRA-2026-014"
            dica="Opcional. Usado para localizar o projeto pelo código da sua empresa."
          />

          {erro ? (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="submit" disabled={enviando}>
              {enviando ? <Loader2 className="animate-spin" /> : null}
              Criar projeto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
