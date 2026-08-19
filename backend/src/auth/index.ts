import { randomUUID } from "node:crypto";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { organization } from "better-auth/plugins";

import { prisma } from "../db";
import { getEnv } from "../env";
import { ac, roles } from "./permissions";

const env = getEnv();

/**
 * Instancia do Better Auth.
 *
 * Decisoes:
 *  - e-mail + senha (sem OAuth na v1): o publico e escritorio de engenharia,
 *    onde login social raramente e requisito;
 *  - toda conta nasce dentro de uma organizacao, porque projeto, orcamento e
 *    composicao propria sao sempre da organizacao, nunca do usuario solto;
 *  - papeis vem de src/auth/permissions.ts, compartilhados com a UI.
 */
export const auth = betterAuth({
  appName: "OrcaEng",
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
    transaction: true,
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    // Sem provedor de e-mail configurado ainda; exigir verificacao aqui
    // travaria o primeiro acesso. Ativar junto com o envio de e-mail.
    requireEmailVerification: false,
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      // Evita uma consulta ao banco a cada navegacao; 5 minutos e curto o
      // bastante para revogacao de acesso continuar praticamente imediata.
      enabled: true,
      maxAge: 5 * 60,
    },
  },

  advanced: {
    database: {
      generateId: () => randomUUID(),
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await ensurePersonalOrganization(user.id, user.name, user.email);
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          // Sem organizacao ativa na sessao, toda tela precisaria perguntar
          // "em qual organizacao?" antes de mostrar qualquer dado.
          const membership = await prisma.member.findFirst({
            where: { userId: session.userId },
            orderBy: { createdAt: "asc" },
            select: { organizationId: true },
          });

          return {
            data: {
              ...session,
              activeOrganizationId: membership?.organizationId ?? null,
            },
          };
        },
      },
    },
  },

  plugins: [
    organization({
      ac,
      roles,
      creatorRole: "owner",
      allowUserToCreateOrganization: true,
      organizationLimit: 10,
      membershipLimit: 100,
    }),
  ],
});

export type Auth = typeof auth;
export type Session = Auth["$Infer"]["Session"];

/**
 * Cria a organizacao inicial do usuario logo apos o cadastro.
 *
 * Sem isso o usuario entraria no sistema sem contexto para criar projeto, e a
 * primeira tela seria um formulario burocratico. O slug leva um sufixo curto
 * para nao colidir entre pessoas de mesmo nome.
 */
async function ensurePersonalOrganization(
  userId: string,
  name: string,
  email: string,
): Promise<void> {
  const base = slugify(name || email.split("@")[0] || "organizacao");
  const slug = `${base}-${randomUUID().slice(0, 6)}`;

  await prisma.$transaction(async (tx) => {
    const organizationRecord = await tx.organization.create({
      data: {
        id: randomUUID(),
        name: name ? `Organização de ${name}` : "Minha organização",
        slug,
      },
    });

    await tx.member.create({
      data: {
        id: randomUUID(),
        organizationId: organizationRecord.id,
        userId,
        role: "owner",
      },
    });
  });
}

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "organizacao";
}

export {
  ac,
  admin,
  APP_ROLES,
  isAppRole,
  orcamentista,
  owner,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  roles,
  statement,
  visualizador,
  type AppRole,
} from "./permissions";
