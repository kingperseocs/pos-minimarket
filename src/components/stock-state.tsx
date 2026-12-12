import { AlertTriangleIcon, CircleAlertIcon, CircleCheckIcon, PackageXIcon } from "lucide-react";
import {
  STOCK_STATE_LABELS,
  type StockState,
} from "@/domain/services/stock-alert";
import { cn } from "@/lib/utils";

// One soft traffic light for stock everywhere (till, inventory, products,
// warehouse, bell): green = con stock, yellow = bajo, orange = por acabarse,
// red = agotado. Pastel backgrounds with dark text so it reads without
// shouting; never colour alone: every badge also carries text and an icon.
export const STOCK_TONE: Record<StockState, { badge: string; text: string; ring: string; cell: string }> = {
  ok: {
    badge: "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-400/10 dark:text-emerald-200 dark:ring-emerald-400/25",
    text: "text-emerald-700 dark:text-emerald-300",
    ring: "",
    cell: "bg-emerald-50/60 dark:bg-emerald-400/5",
  },
  low: {
    badge: "bg-yellow-50 text-yellow-800 ring-yellow-200 dark:bg-yellow-400/10 dark:text-yellow-200 dark:ring-yellow-400/25",
    text: "text-yellow-700 dark:text-yellow-300",
    ring: "ring-2 ring-yellow-200 dark:ring-yellow-400/30",
    cell: "bg-yellow-50/80 dark:bg-yellow-400/10",
  },
  critical: {
    badge: "bg-orange-50 text-orange-800 ring-orange-200 dark:bg-orange-400/10 dark:text-orange-200 dark:ring-orange-400/25",
    text: "text-orange-700 dark:text-orange-300",
    ring: "ring-2 ring-orange-200 dark:ring-orange-400/35",
    cell: "bg-orange-50/80 dark:bg-orange-400/10",
  },
  out: {
    badge: "bg-rose-100 text-rose-800 ring-rose-200 dark:bg-rose-400/15 dark:text-rose-200 dark:ring-rose-400/30",
    text: "font-semibold text-rose-700 dark:text-rose-300",
    ring: "ring-2 ring-rose-200 dark:ring-rose-400/40",
    cell: "bg-rose-50 dark:bg-rose-400/10",
  },
};

export const STOCK_ICONS: Record<StockState, typeof AlertTriangleIcon> = {
  ok: CircleCheckIcon,
  low: AlertTriangleIcon,
  critical: CircleAlertIcon,
  out: PackageXIcon,
};

// "✓ Quedan 25" / "⚠ Quedan 3" / "Agotado".
export function StockBadge({
  state,
  units,
  className,
  label,
}: {
  state: StockState;
  units: number;
  className?: string;
  // Overrides the visible text.
  label?: string;
}) {
  const Icon = STOCK_ICONS[state];
  const text = label ?? (state === "out" ? STOCK_STATE_LABELS.out : `Quedan ${units}`);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset tabular-nums",
        STOCK_TONE[state].badge,
        className,
      )}
      title={`${STOCK_STATE_LABELS[state]}: ${units} ${units === 1 ? "unidad" : "unidades"}`}
    >
      <Icon className="size-3.5" aria-hidden />
      {text}
    </span>
  );
}
