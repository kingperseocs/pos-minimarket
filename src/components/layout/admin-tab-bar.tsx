"use client";

import { GlobeIcon, HouseIcon, ShoppingCartIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { USER_ROLE_LABELS } from "@/domain/entities/user";
import { ADMIN_NAV, LANDING_URL } from "./admin-nav";
import { AREAS } from "./area-links";
import { isTabActive, MobileTabBar } from "./mobile-tab-bar";

const section = (href: string) => ADMIN_NAV.find((item) => item.href === href)!;

const HOME = { ...section("/admin"), label: "Inicio", icon: HouseIcon };
const SALES = section("/admin/sales");
const INVENTORY = section("/admin/inventory");
const SELL = { href: "/pos", label: "Vender", icon: ShoppingCartIcon };
const IN_BAR = new Set([HOME.href, SALES.href, INVENTORY.href, SELL.href]);

const LINKS = [
  ...ADMIN_NAV.filter((item) => !IN_BAR.has(item.href)),
  ...AREAS.filter((area) => area.permission === "stock"),
  { href: LANDING_URL, label: "Sitio web", icon: GlobeIcon, external: true },
];

export function AdminTabBar({ userName }: { userName: string }) {
  return (
    <MobileTabBar
      label="Administración"
      start={[HOME, SALES]}
      center={SELL}
      end={INVENTORY}
      links={LINKS}
      userName={userName}
      roleLabel={USER_ROLE_LABELS.admin}
    />
  );
}

// On a phone the header says where you are (the sidebar isn't there to).
export function AdminMobileTitle() {
  const pathname = usePathname();
  const current = ADMIN_NAV.find((item) => isTabActive(item, pathname));
  return (
    <Link href="/admin" className="flex min-w-0 items-center gap-2 font-heading font-semibold md:hidden">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <StoreIcon className="size-4" aria-hidden />
      </span>
      <span className="truncate">{current?.label ?? "Administración"}</span>
    </Link>
  );
}
