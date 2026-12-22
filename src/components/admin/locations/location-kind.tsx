import { CupSodaIcon, type LucideIcon, StoreIcon, WarehouseIcon } from "lucide-react";
import { LOCATION_KIND_SHORT, type LocationKind } from "@/domain/entities/location";
import { cn } from "@/lib/utils";

export const LOCATION_KIND_ICONS: Record<LocationKind, LucideIcon> = {
  warehouse: WarehouseIcon,
  store: StoreIcon,
  vending: CupSodaIcon,
};

// Quiosco in the brand colour, machines in teal, the Almacén muted.
const TONES: Record<LocationKind, string> = {
  store: "bg-primary/10 text-primary ring-primary/20",
  vending: "bg-teal-500/10 text-teal-700 ring-teal-600/20 dark:text-teal-300",
  warehouse: "bg-muted text-muted-foreground ring-border",
};

export function LocationKindBadge({ kind, className }: { kind: LocationKind; className?: string }) {
  const Icon = LOCATION_KIND_ICONS[kind];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONES[kind],
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {LOCATION_KIND_SHORT[kind]}
      {kind === "warehouse" && <span className="font-normal opacity-80">· no vende</span>}
    </span>
  );
}
