/**
 * Erro de autenticacao/autorizacao.
 *
 * A mensagem e sempre generica de proposito: detalhar "usuario existe mas nao
 * tem permissao X no projeto Y" entrega estrutura interna para quem sonda.
 *
 * Modulo sem I/O — pode ser importado por actions e pelo cliente sem puxar Prisma.
 */
export class AuthError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message?: string) {
    super(message ?? (status === 401 ? "Não autenticado." : "Acesso negado."));
    this.name = "AuthError";
    this.status = status;
  }
}
