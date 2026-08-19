import { z } from "zod";

/**
 * Schemas compartilhados entre formularios do cliente e as actions do
 * servidor. A validacao roda nos dois lados de proposito: no cliente para dar
 * retorno imediato, no servidor porque a do cliente pode ser burlada.
 */

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Informe o e-mail.")
  .max(254, "E-mail muito longo.")
  .pipe(z.email("E-mail inválido."));

export const senhaSchema = z
  .string()
  .min(10, "A senha precisa de pelo menos 10 caracteres.")
  .max(128, "A senha pode ter no máximo 128 caracteres.");

export const loginSchema = z.object({
  email: emailSchema,
  senha: z.string().min(1, "Informe a senha."),
});

export const cadastroSchema = z
  .object({
    nome: z
      .string()
      .trim()
      .min(2, "Informe seu nome.")
      .max(80, "Nome muito longo."),
    email: emailSchema,
    senha: senhaSchema,
    confirmacao: z.string(),
  })
  .refine((dados) => dados.senha === dados.confirmacao, {
    path: ["confirmacao"],
    message: "As senhas não conferem.",
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type CadastroInput = z.infer<typeof cadastroSchema>;

/** Converte o erro do zod em um mapa campo -> primeira mensagem. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const resultado: Record<string, string> = {};
  for (const issue of error.issues) {
    const campo = issue.path.join(".");
    if (campo && !resultado[campo]) resultado[campo] = issue.message;
  }
  return resultado;
}
