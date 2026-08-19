import { createAccessControl } from "better-auth/plugins/access";
import {
  adminAc,
  defaultStatements,
  ownerAc,
} from "better-auth/plugins/organization/access";

/**
 * Controle de acesso do OrcaEng.
 *
 * Os "statements" descrevem o que existe para ser protegido; os papeis dizem
 * quem pode fazer o que. Manter isso em um modulo puro (sem banco) permite
 * usar a mesma checagem no servidor e na UI, sem duplicar regra.
 */
export const statement = {
  ...defaultStatements,
  projeto: ["criar", "ler", "atualizar", "excluir"],
  orcamento: ["criar", "ler", "atualizar", "excluir", "aprovar", "versionar"],
  composicao: ["criar", "ler", "atualizar", "excluir"],
  base: ["ler", "importar"],
  filtro: ["criar", "ler", "atualizar", "excluir"],
} as const;

export const ac = createAccessControl(statement);

const DOMINIO_TOTAL = {
  projeto: ["criar", "ler", "atualizar", "excluir"],
  orcamento: ["criar", "ler", "atualizar", "excluir", "aprovar", "versionar"],
  composicao: ["criar", "ler", "atualizar", "excluir"],
  base: ["ler", "importar"],
  filtro: ["criar", "ler", "atualizar", "excluir"],
} as const;

/** Dono da organizacao: pode tudo, inclusive excluir a organizacao. */
export const owner = ac.newRole({
  ...ownerAc.statements,
  ...DOMINIO_TOTAL,
});

/** Administrador: gerencia pessoas e dados, mas nao apaga a organizacao. */
export const admin = ac.newRole({
  ...adminAc.statements,
  ...DOMINIO_TOTAL,
});

/**
 * Orcamentista: o papel do dia a dia. Cria e edita orcamentos e composicoes
 * proprias, mas nao aprova orcamento nem gerencia usuarios — aprovar e
 * responsabilidade de quem assina a obra.
 */
export const orcamentista = ac.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  projeto: ["criar", "ler", "atualizar"],
  orcamento: ["criar", "ler", "atualizar", "versionar"],
  composicao: ["criar", "ler", "atualizar"],
  base: ["ler"],
  filtro: ["criar", "ler", "atualizar", "excluir"],
});

/** Visualizador: leitura, mais filtros pessoais para conseguir navegar. */
export const visualizador = ac.newRole({
  organization: [],
  member: [],
  invitation: [],
  team: [],
  ac: ["read"],
  projeto: ["ler"],
  orcamento: ["ler"],
  composicao: ["ler"],
  base: ["ler"],
  filtro: ["criar", "ler", "atualizar", "excluir"],
});

export const roles = { owner, admin, orcamentista, visualizador };

export type AppRole = keyof typeof roles;

export const APP_ROLES = Object.keys(roles) as AppRole[];

/** Rotulos em portugues para exibir na UI. */
export const ROLE_LABELS: Record<AppRole, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  orcamentista: "Orçamentista",
  visualizador: "Visualizador",
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  owner: "Controle total, incluindo exclusão da organização.",
  admin: "Gerencia pessoas, projetos e aprova orçamentos.",
  orcamentista: "Cria e edita orçamentos e composições próprias.",
  visualizador: "Somente leitura de projetos e orçamentos.",
};

export function isAppRole(value: string): value is AppRole {
  return (APP_ROLES as string[]).includes(value);
}
