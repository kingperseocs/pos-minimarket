"use client";

import { useSyncExternalStore } from "react";
import { getShiftUi, getShiftUiOnServer, subscribeShiftUi } from "./shift-ui-store";

const timeFormat = new Intl.DateTimeFormat("es-PE", { hour: "2-digit", minute: "2-digit" });

// In the till's header, next to the goal: "● Abierta desde 06:05 p. m." while
// a shift is open (just "● 06:05 p. m." on a phone). Status only.
export function ShiftOpenChip() {
  const { hasOpenShift, openedAt } = useSyncExternalStore(
    subscribeShiftUi,
    getShiftUi,
    getShiftUiOnServer,
  );
  if (!hasOpenShift || !openedAt) return null;
  const time = timeFormat.format(new Date(openedAt));
  return (
    <span
      role="status"
      title={`Caja abierta desde ${time}`}
      aria-label={`Caja abierta desde ${time}`}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-2.5 text-sm font-medium whitespace-nowrap text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
    >
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
      </span>
      <span className="hidden sm:inline">Abierta desde</span>
      <span className="tabular-nums">{time}</span>
    </span>
  );
}
