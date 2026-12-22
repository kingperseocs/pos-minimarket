"use client";

import { ListChecksIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { SetupStepsList, type SetupStep } from "@/components/admin/setup-steps";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// What still needs the admin, behind one icon on the dashboard: the setup
// steps not done yet and till shifts to review. Hidden when nothing is left.
export function PendingTasksPopover({
  steps,
  cash,
}: {
  steps: SetupStep[];
  cash: { closed: number; openLong: number };
}) {
  const stepsLeft = steps.filter((step) => !step.done).length;
  const cashLines = [
    cash.closed > 0 &&
      `${cash.closed} ${cash.closed === 1 ? "caja por revisar" : "cajas por revisar"}`,
    cash.openLong > 0 &&
      `${cash.openLong} ${cash.openLong === 1 ? "caja abierta" : "cajas abiertas"} hace más de 12 horas`,
  ].filter((line): line is string => Boolean(line));
  const count = stepsLeft + cashLines.length;
  if (count === 0) return null;

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className="relative size-10 rounded-full"
            aria-label={`${count} ${count === 1 ? "pendiente" : "pendientes"}`}
          />
        }
      >
        <ListChecksIcon className="size-5" aria-hidden />
        <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[0.7rem] font-semibold text-primary-foreground tabular-nums">
          {count}
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] gap-4 p-4">
        {cashLines.length > 0 && (
          <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{cashLines.join(" · ")}</span>
              <Link href="/admin/caja" className="text-xs underline">
                Ver cierres de caja
              </Link>
            </div>
          </div>
        )}
        {stepsLeft > 0 && (
          <div className="flex flex-col gap-2">
            <div>
              <p className="text-sm font-semibold">Primeros pasos</p>
              <p className="text-xs text-muted-foreground">
                Sigue este orden y tu caja quedará lista para vender.
              </p>
            </div>
            <SetupStepsList steps={steps} />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
