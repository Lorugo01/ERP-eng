import type { ReactNode } from "react";
import Link from "next/link";

import { MobileNav } from "@/components/app-shell/mobile-nav";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { ThemeToggle } from "@/components/app-shell/theme-toggle";
import { UserMenu } from "@/components/app-shell/user-menu";
import { requireContext } from "@/lib/session";
import { ROLE_LABELS } from "@orcaeng/backend/permissions";

export default async function AppLayout({ children }: { children: ReactNode }) {
  // Barreira de autenticacao real da aplicacao. O proxy so evita a renderizacao
  // desnecessaria; e aqui que a sessao e a organizacao ativa sao validadas.
  const contexto = await requireContext();

  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <div className="flex h-14 items-center px-5">
          <Link href="/" className="text-base font-semibold tracking-tight">
            OrçaEng
          </Link>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
          <MobileNav />
          <div className="flex-1" />
          <ThemeToggle />
          <UserMenu
            nome={contexto.userName}
            email={contexto.userEmail}
            papel={ROLE_LABELS[contexto.role]}
          />
        </header>

        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
