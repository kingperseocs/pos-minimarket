import {
  CalendarClockIcon,
  IdCardIcon,
  LayoutDashboardIcon,
  type LucideIcon,
  MapPinIcon,
  PackageIcon,
  PercentIcon,
  ReceiptTextIcon,
  SendIcon,
  ShieldCheckIcon,
  TagsIcon,
  TruckIcon,
  UsersIcon,
  WalletIcon,
  WarehouseIcon,
} from "lucide-react";

// The client's public landing page (opens outside the POS, in a new tab).
export const LANDING_URL = "https://navefozvending.vercel.app";

// The admin's sections: the sidebar on a PC, the bottom bar and its "Más" on
// a phone.
export const ADMIN_NAV: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  // "/admin" must match exactly, otherwise it would stay highlighted on
  // every nested admin route.
  { href: "/admin", label: "Dashboard", icon: LayoutDashboardIcon, exact: true },
  { href: "/admin/sales", label: "Ventas", icon: ReceiptTextIcon },
  { href: "/admin/caja", label: "Cierres de caja", icon: WalletIcon },
  { href: "/admin/categories", label: "Categorías", icon: TagsIcon },
  { href: "/admin/products", label: "Productos", icon: PackageIcon },
  { href: "/admin/descuentos", label: "Descuentos", icon: PercentIcon },
  { href: "/admin/inventory", label: "Inventario", icon: WarehouseIcon },
  { href: "/admin/suppliers", label: "Proveedores", icon: TruckIcon },
  { href: "/admin/users", label: "Usuarios", icon: UsersIcon },
  { href: "/admin/workers", label: "Aeropuerto", icon: IdCardIcon },
  { href: "/admin/asistencia", label: "Asistencia", icon: CalendarClockIcon },
  { href: "/admin/ubicaciones", label: "Ubicaciones", icon: MapPinIcon },
  { href: "/admin/notificaciones", label: "Notificaciones", icon: SendIcon },
  { href: "/admin/audit", label: "Auditoría", icon: ShieldCheckIcon },
];
