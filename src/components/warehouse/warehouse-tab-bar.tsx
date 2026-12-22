"use client";

import {
  ArrowRightLeftIcon,
  BoxesIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  HistoryIcon,
  PackagePlusIcon,
  TruckIcon,
} from "lucide-react";
import { AttendanceBadge } from "@/components/attendance/attendance-badge";
import { AREAS } from "@/components/layout/area-links";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { can, USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";

export function WarehouseTabBar({
  userName,
  role,
  pendingRequests,
}: {
  userName: string;
  role: UserRole;
  // The cashier's requests waiting to be prepared.
  pendingRequests: number;
}) {
  return (
    <MobileTabBar
      label="Almacén-Home"
      start={[
        { href: "/almacen", label: "Stock", icon: BoxesIcon, exact: true },
        { href: "/almacen/ingreso", label: "Recibir", icon: PackagePlusIcon },
      ]}
      center={{
        href: "/almacen/traslado",
        label: "Trasladar",
        icon: ArrowRightLeftIcon,
        badge: pendingRequests,
      }}
      end={{ href: "/almacen/conteo", label: "CheckList", icon: ClipboardCheckIcon }}
      links={[
        { href: "/almacen/traslado/historial", label: "Historial", icon: HistoryIcon },
        { href: "/almacen/recepciones", label: "Recepciones", icon: TruckIcon },
        { href: "/almacen/por-vencer", label: "Por vencer", icon: CalendarClockIcon },
        ...AREAS.filter((area) => area.permission !== "stock" && can(role, area.permission)),
      ]}
      userName={userName}
      roleLabel={USER_ROLE_LABELS[role]}
    >
      <AttendanceBadge />
    </MobileTabBar>
  );
}
