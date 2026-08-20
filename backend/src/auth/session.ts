import { prisma } from "../db";
import { auth } from "./index";
import { isAppRole } from "./permissions";
import { AuthError, type ActiveContext } from "./access";

export { AuthError, assertCan, can, type ActiveContext } from "./access";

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

