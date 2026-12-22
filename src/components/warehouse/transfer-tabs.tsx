"use client";

import type { Route } from "next";
import { HistoryIcon, SendIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS: { href: Route; label: string; icon: typeof SendIcon }[] = [
  { href: "/almacen/traslado", label: "Nuevo traslado", icon: SendIcon },
  { href: "/almacen/traslado/historial", label: "Historial", icon: HistoryIcon },
];

// The two halves of Trasladar: prepare one, or look back at the past ones.
export function TransferTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Traslados" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
      {TABS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors",
              active
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
