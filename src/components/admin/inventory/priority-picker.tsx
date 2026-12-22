"use client";

import {
  TRANSFER_REQUEST_PRIORITIES,
  TRANSFER_REQUEST_PRIORITY_ICONS,
  TRANSFER_REQUEST_PRIORITY_LABELS,
  type TransferRequestPriority,
} from "@/domain/entities/receiving";
import { cn } from "@/lib/utils";

const ACTIVE: Record<TransferRequestPriority, string> = {
  high: "bg-rose-100 text-rose-800 ring-rose-300 dark:bg-rose-500/20 dark:text-rose-200 dark:ring-rose-500/40",
  medium: "bg-amber-100 text-amber-800 ring-amber-300 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-500/40",
  low: "bg-emerald-100 text-emerald-800 ring-emerald-300 dark:bg-emerald-500/20 dark:text-emerald-200 dark:ring-emerald-500/40",
};

// "Prioridad: 🔴 Alta | 🟡 Media | 🟢 Baja", segmented and finger-sized.
export function PriorityPicker({
  value,
  onChange,
  compact = false,
}: {
  value: TransferRequestPriority;
  onChange: (value: TransferRequestPriority) => void;
  compact?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Prioridad" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
      {TRANSFER_REQUEST_PRIORITIES.map((priority) => (
        <button
          key={priority}
          type="button"
          role="radio"
          aria-checked={value === priority}
          onClick={() => onChange(priority)}
          className={cn(
            "flex items-center justify-center gap-1.5 rounded-md text-sm font-medium transition-colors",
            compact ? "min-h-8 px-2" : "min-h-10 px-3",
            value === priority
              ? cn("ring-1 ring-inset", ACTIVE[priority])
              : "text-muted-foreground hover:bg-background/60",
          )}
        >
          <span aria-hidden>{TRANSFER_REQUEST_PRIORITY_ICONS[priority]}</span>
          {TRANSFER_REQUEST_PRIORITY_LABELS[priority]}
        </button>
      ))}
    </div>
  );
}
