"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isAtivo, NAV_ITEMS } from "@/components/app-shell/nav";
import { cn } from "@/lib/utils";

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-1" aria-label="Navegação principal">
      {NAV_ITEMS.map((item) => {
        const ativo = isAtivo(pathname, item);
        const Icone = item.icone;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={ativo ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              ativo
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
            )}
          >
            <Icone className="size-4 shrink-0" />
            {item.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
