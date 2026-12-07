import { WalletIcon } from "lucide-react";
import { Suspense } from "react";
import { listShiftsUseCase } from "@/application/use-cases/cash/cash-shifts";
import { AuditRangeFilter } from "@/components/admin/audit/audit-range-filter";
import { ShiftTable } from "@/components/admin/cash/shift-table";
import { ExportButton } from "@/components/admin/table-filters";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { TableSkeleton } from "@/components/layout/page-skeleton";
import { storeDateKey, storeDayRange } from "@/domain/value-objects/store-time";
import { cashShiftRepository } from "@/infrastructure/repositories";
import { parseDateRange } from "@/lib/date-range";

async function ShiftsContent({ from, to }: { from: string; to: string }) {
  const shifts = await listShiftsUseCase(
    cashShiftRepository,
    storeDayRange(from).from,
    storeDayRange(to).to,
  );

  if (shifts.length === 0) {
    return (
      <EmptyState
        icon={WalletIcon}
        title="No hay turnos en estas fechas"
        description="Cada cajero abre caja al empezar su turno y la cierra al terminar. Aquí verás si el dinero cuadra."
      />
    );
  }

  return <ShiftTable shifts={shifts} />;
}

export default async function CashShiftsPage({ searchParams }: PageProps<"/admin/caja">) {
  const today = storeDateKey(new Date());
  const { from, to } = parseDateRange(await searchParams, today);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Cierres de caja"
        description="Cada turno: con cuánto abrió, cuánto debía haber y cuánto se contó al cerrar."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <AuditRangeFilter from={from} to={to} today={today} basePath="/admin/caja" />
            <ExportButton href="/api/admin/cash-shifts/export" />
          </div>
        }
      />
      <Suspense key={`${from}-${to}`} fallback={<TableSkeleton />}>
        <ShiftsContent from={from} to={to} />
      </Suspense>
    </div>
  );
}
