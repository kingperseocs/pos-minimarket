"use client";

import type { Route } from "next";
import {
  ArrowRightLeftIcon,
  BoxesIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  PackagePlusIcon,
  TruckIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// One colour per section, so each tile is recognised at a glance.
const TILES: { href: Route; title: string; short: string; icon: typeof BoxesIcon; color: string }[] = [
  { href: "/almacen", title: "Stock", short: "Stock", icon: BoxesIcon, color: "bg-sky-600 hover:bg-sky-700" },
  {
    href: "/almacen/ingreso",
    title: "Recibir mercadería",
    short: "Recibir",
    icon: PackagePlusIcon,
    color: "bg-emerald-600 hover:bg-emerald-700",
  },
  {
    href: "/almacen/traslado",
    title: "Trasladar a un punto",
    short: "Trasladar",
    icon: ArrowRightLeftIcon,
    color: "bg-violet-600 hover:bg-violet-700",
  },
  {
    href: "/almacen/conteo",
    title: "CheckList del día",
    short: "CheckList",
    icon: ClipboardCheckIcon,
    color: "bg-amber-500 hover:bg-amber-600",
  },
];

// The Almacén's menu: coloured tiles, two per row on a PC (they stay put
// while the right side changes) and one row of four on a
// tablet. Phones use the bottom bar instead.
export function WarehouseNav({ pendingRequests = 0 }: { pendingRequests?: number }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/almacen" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <nav aria-label="Almacén-Home" className="hidden grid-cols-4 gap-2 md:grid lg:grid-cols-2 lg:gap-3">
      {TILES.map(({ href, title, short, icon: Icon, color }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-center text-white shadow-sm transition-all lg:min-h-28 lg:gap-2 lg:rounded-2xl lg:p-3",
              color,
              active
                ? "ring-2 ring-foreground/70 ring-offset-2 ring-offset-background lg:ring-4"
                : "opacity-90 hover:opacity-100",
            )}
          >
            {href === "/almacen/traslado" && pendingRequests > 0 && (
              // The admin's requests waiting to be prepared.
              <span
                aria-label={`${pendingRequests} pedidos por preparar`}
                className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white ring-2 ring-background"
              >
                {pendingRequests}
              </span>
            )}
            <Icon className="size-5 lg:size-9" strokeWidth={1.75} aria-hidden />
            <span className="text-xs font-semibold leading-tight lg:hidden">{short}</span>
            <span className="hidden text-sm font-semibold leading-tight lg:block">{title}</span>
          </Link>
        );
      })}
    </nav>
  );
}

const NOTICE_ICONS = {
  expiry: CalendarClockIcon,
  receptions: TruckIcon,
  requests: ClipboardListIcon,
};

// A short notice under the menu ("2 lotes vencidos") that opens its detail
// on the right.
export function WarehouseNotice({
  href,
  tone,
  icon,
  children,
}: {
  href: Route;
  tone: "amber" | "red" | "sky";
  // A key, not the component: it comes from a server component.
  icon: keyof typeof NOTICE_ICONS;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const active = pathname === href;
  const Icon = NOTICE_ICONS[icon];
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ring-1 ring-inset transition-colors lg:text-sm",
        tone === "red" && "bg-red-50 text-red-800 ring-red-200 hover:bg-red-100 dark:bg-red-500/10 dark:text-red-200 dark:ring-red-500/30",
        tone === "amber" && "bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30",
        tone === "sky" && "bg-sky-50 text-sky-900 ring-sky-200 hover:bg-sky-100 dark:bg-sky-500/10 dark:text-sky-200 dark:ring-sky-500/30",
        active && "ring-2",
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </Link>
  );
}
