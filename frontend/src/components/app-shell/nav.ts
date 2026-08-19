import type { Route } from "next";
import {
  Boxes,
  Database,
  FolderKanban,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: Route;
  rotulo: string;
  icone: LucideIcon;
  /** Marca o item como ativo tambem nas subrotas. */
  prefixo?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/", rotulo: "Painel", icone: LayoutDashboard },
  { href: "/projetos", rotulo: "Projetos", icone: FolderKanban, prefixo: true },
  { href: "/composicoes", rotulo: "Composições", icone: Boxes, prefixo: true },
  { href: "/bases", rotulo: "Bases oficiais", icone: Database, prefixo: true },
];

export function isAtivo(pathname: string, item: NavItem): boolean {
  return item.prefixo ? pathname.startsWith(item.href) : pathname === item.href;
}
