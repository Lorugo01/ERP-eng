import { AuthError } from "./errors";
import { roles, type AppRole } from "./permissions";

export type { AppRole };
export { AuthError } from "./errors";

export interface ActiveContext {
  userId: string;
  userName: string;
  userEmail: string;
  organizationId: string;
  role: AppRole;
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
