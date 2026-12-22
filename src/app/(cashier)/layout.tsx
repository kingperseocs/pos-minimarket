import { ReceiptTextIcon, StoreIcon, UserRoundIcon } from "lucide-react";
import { getCounterOverviewUseCase } from "@/application/use-cases/inventory/counter-stock";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AttendanceBadge } from "@/components/attendance/attendance-badge";
import { AttendanceGate } from "@/components/attendance/attendance-gate";
import { AttendanceProvider } from "@/components/attendance/attendance-provider";
import { initialAttendance } from "@/components/attendance/initial-state";
import { AppFooter } from "@/components/layout/app-footer";
import { AreaLinks } from "@/components/layout/area-links";
import { FireModeToggle } from "@/components/layout/fire-mode-toggle";
import { LogoutButton } from "@/components/layout/logout-button";
import { CloseShiftButton } from "@/components/pos/close-shift-button";
import { CashierTabBar } from "@/components/pos/cashier-tab-bar";
import { IncomingTransfers } from "@/components/pos/incoming-transfers";
import { ShiftOpenChip } from "@/components/pos/shift-open-chip";
import { listIncomingTransfersUseCase } from "@/application/use-cases/inventory/receive-transfer";
import { counterRepository, receivingRepository } from "@/infrastructure/repositories";
import { getCashierGoalProgressUseCase } from "@/application/use-cases/goals/goal-progress";
import { GoalChip } from "@/components/goals/goal-chip";
import { goalDeps } from "@/infrastructure/deps";
import { requirePagePermission } from "@/infrastructure/auth/guards";

export default async function CashierLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePagePermission("sell");
  const [attendance, goal, incoming, counter] = await Promise.all([
    initialAttendance(user),
    // The team's monthly goal: the rocket's progress, no amounts nor percentages.
    getCashierGoalProgressUseCase(goalDeps),
    // Transfers on their way: the cashier checks them before they're sold.
    listIncomingTransfersUseCase(receivingRepository).catch((error) => {
      console.error("No se pudieron leer los traslados en camino", error);
      return [];
    }),
    // What to bring from the backroom to the counter (mostrador).
    getCounterOverviewUseCase(counterRepository).catch((error) => {
      console.error("No se pudo leer el mostrador", error);
      return { items: [], toRestock: [] };
    }),
  ]);
  const toRestock = counter.toRestock.length;

  return (
    <AttendanceProvider
      userId={user.id}
      name={user.name ?? ""}
      role={user.role}
      initial={attendance}
    >
      {/* Exactly the screen's height: the till fills what the header and
          footer leave (whatever their size), other pages scroll inside. */}
      <div className="flex h-dvh flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2 md:px-4 md:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex items-center gap-2 font-heading font-semibold">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <StoreIcon className="size-4" aria-hidden />
              </span>
              <span className="hidden sm:inline">NAVEXPRESS ·</span> Caja
            </span>
            <GoalChip goal={goal} align="start" />
            {/* Shown only while a shift is open at the till. */}
            <ShiftOpenChip />
          </div>
          {/* On a phone all this is in the bottom bar and its "Más". */}
          <div className="hidden items-center gap-3 md:flex">
            <AreaLinks role={user.role} current="sell" />
            <Button size="sm" variant="outline" nativeButton={false} render={<Link href="/pos/comprobantes" />}>
              <ReceiptTextIcon data-icon="inline-start" />
              <span className="hidden md:inline">Comprobantes</span>
            </Button>
            {/* The counter: amber while something has to come out of the backroom. */}
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<Link href="/pos/mostrador" />}
              className={cn(toRestock > 0 && "border-amber-500 bg-amber-500/10 text-amber-800 dark:text-amber-300")}
            >
              <StoreIcon data-icon="inline-start" />
              <span className="hidden md:inline">Mostrador</span>
              {toRestock > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white tabular-nums">
                  {toRestock}
                </span>
              )}
            </Button>
            {/* Next to Comprobantes: the transfers to check (amber while some wait). */}
            <IncomingTransfers initial={incoming} />
            <AttendanceBadge />
            <span className="hidden items-center gap-1.5 text-sm text-muted-foreground sm:flex">
              <UserRoundIcon className="size-4" aria-hidden />
              {user.name}
            </span>
            {/* Shown only while a shift is open at the till. */}
            <CloseShiftButton />
            <FireModeToggle />
            <LogoutButton />
          </div>
        </header>
        {/* Cashiers see the till only after "Marcar entrada". */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <AttendanceGate>{children}</AttendanceGate>
        </main>
        <AppFooter className="hidden md:flex" />
        <CashierTabBar
          userName={user.name ?? ""}
          role={user.role}
          incoming={incoming.length}
          toRestock={toRestock}
        />
      </div>
    </AttendanceProvider>
  );
}
