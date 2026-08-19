import { prisma } from "../db";
import { auth } from "./index";
import { isAppRole, roles, type AppRole } from "./permissions";

/**
 * Erro de autenticacao/autorizacao.
 *
 * A mensagem e sempre generica de proposito: detalhar "usuario existe mas nao
 * tem permissao X no projeto Y" entrega estrutura interna para quem sonda.
 */
export class AuthError extends Error {
  readonly status: 401 | 403;

  constructor(status: 401 | 403, message?: string) {
    super(message ?? (status === 401 ? "Não autenticado." : "Acesso negado."));
    this.name = "AuthError";
    this.status = status;
  }
}

export interface ActiveContext {
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  role: AppRole;
}

/** Sessao atual, ou null. Nao lanca — use quando a rota e publica. */
export async function getSession(headers: Headers) {
  return auth.api.getSession({ headers });
}

/**
 * Sessao + organizacao ativa + papel, resolvidos de uma vez.
 *
 * Toda action e route handler autenticado comeca por aqui: e o unico lugar
 * que decide de qual organizacao os dados serao lidos, o que impede que um
 * `organizationId` vindo do cliente seja usado sem checagem.
 */
export async function requireContext(headers: Headers): Promise<ActiveContext> {
  const session = await getSession(headers);

  if (!session?.user) throw new AuthError(401);

  const organizationId = session.session.activeOrganizationId;
  if (!organizationId) throw new AuthError(403);

  const membership = await prisma.member.findUnique({
    where: {
      organizationId_userId: { organizationId, userId: session.user.id },
    },
    select: { role: true },
  });

  if (!membership) throw new AuthError(403);

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    organizationId,
    role: isAppRole(membership.role) ? membership.role : "visualizador",
  };
}

type Statements = typeof roles.owner.statements;
type Resource = keyof Statements;

/**
 * Checagem de permissao sem ida ao banco: o papel ja veio no contexto.
 * Use `can` para decidir o que renderizar e `assertCan` para bloquear a acao.
 */
export function can<R extends Resource>(
  role: AppRole,
  resource: R,
  action: Statements[R][number],
): boolean {
  const result = roles[role].authorize({ [resource]: [action] } as never);
  return result.success;
}

export function assertCan<R extends Resource>(
  context: ActiveContext,
  resource: R,
  action: Statements[R][number],
): void {
  if (!can(context.role, resource, action)) throw new AuthError(403);
}
