/**
 * Ponto de entrada do pacote @orcaeng/backend.
 *
 * Reexporta apenas o que o frontend consome com frequencia. Modulos pesados
 * (importador SINAPI, indexador) ficam em subcaminhos proprios para nao
 * entrarem no bundle de quem so precisa do dominio.
 */
export { prisma } from "./db";
export { getEnv, type ServerEnv } from "./env";

export { auth, type Auth, type Session } from "./auth/index";
export {
  APP_ROLES,
  isAppRole,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AppRole,
} from "./auth/permissions";
export {
  assertCan,
  AuthError,
  can,
  getSession,
  requireContext,
  type ActiveContext,
} from "./auth/session";
