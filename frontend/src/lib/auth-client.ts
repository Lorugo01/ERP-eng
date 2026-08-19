"use client";

import { ac, roles } from "@orcaeng/backend/permissions";
import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/**
 * Cliente de autenticacao usado nos componentes de cliente.
 *
 * Recebe o mesmo `ac`/`roles` do servidor para que `authClient.organization
 * .checkRolePermission` decida o que renderizar com exatamente a mesma regra
 * que o servidor usa para bloquear. A checagem do cliente e so cosmetica: a
 * autorizacao de verdade acontece em requireContext/assertCan.
 */
export const authClient = createAuthClient({
  plugins: [organizationClient({ ac, roles })],
});

export const { signIn, signUp, signOut, useSession } = authClient;
