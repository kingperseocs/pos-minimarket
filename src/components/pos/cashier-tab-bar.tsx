"use client";

import {
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  LockIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  StoreIcon,
  TruckIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import { AttendanceBadge } from "@/components/attendance/attendance-badge";
import { AREAS } from "@/components/layout/area-links";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { can, USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import {
  getIncomingCount,
  getIncomingCountOnServer,
  subscribeIncomingCount,
} from "./incoming-count-store";
import {
  getShiftUi,
  getShiftUiOnServer,
  requestShiftView,
  subscribeShiftUi,
} from "./shift-ui-store";

export function CashierTabBar({
  userName,
  role,
  incoming,
  toRestock,
}: {
  userName: string;
  role: UserRole;
  // Transfers on their way when the page loaded; the live count follows.
  incoming: number;
  // Products to bring from the backroom to the counter.
  toRestock: number;
}) {
  const { hasOpenShift } = useSyncExternalStore(subscribeShiftUi, getShiftUi, getShiftUiOnServer);
  const liveIncoming = useSyncExternalStore(
    subscribeIncomingCount,
    getIncomingCount,
    getIncomingCountOnServer,
  );

  return (
    <MobileTabBar
      label="Caja"
      start={[
        { href: "/pos/comprobantes", label: "Boletas", icon: ReceiptTextIcon },
        { href: "/pos/mostrador", label: "Mostrador", icon: StoreIcon, badge: toRestock },
      ]}
      center={{ href: "/pos", label: "Vender", icon: ShoppingCartIcon, exact: true }}
      end={{
        href: "/pos/traslados",
        label: "Traslados",
        icon: TruckIcon,
        badge: liveIncoming ?? incoming,
      }}
      links={AREAS.filter((area) => area.permission !== "sell" && can(role, area.permission))}
      // The till's money, only while a shift is open on this device.
      actions={
        hasOpenShift
          ? [
              { label: "Entrada de dinero", icon: ArrowDownToLineIcon, onSelect: () => requestShiftView("in") },
              { label: "Salida de dinero", icon: ArrowUpFromLineIcon, onSelect: () => requestShiftView("out") },
              { label: "Cerrar caja", icon: LockIcon, tone: "warning", onSelect: () => requestShiftView("close") },
            ]
          : []
      }
      userName={userName}
      roleLabel={USER_ROLE_LABELS[role]}
    >
      <AttendanceBadge />
    </MobileTabBar>
  );
}
