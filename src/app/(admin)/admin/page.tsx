import { XIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { getSalesAnalyticsUseCase } from "@/application/use-cases/dashboard/sales-analytics";
import { getSetupProgressUseCase } from "@/application/use-cases/dashboard/setup-progress";
import { getExpiringLotsUseCase } from "@/application/use-cases/inventory/get-inventory";
import { ExpiringLotsPanel } from "@/components/admin/inventory/expiring-lots-panel";
import { LowStockCard } from "@/components/admin/inventory/low-stock-card";
import { getLowStockAlertsUseCase } from "@/application/use-cases/inventory/get-low-stock";
import { getRestockSuggestionsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { SalesAnalyticsSection } from "@/components/admin/analytics/sales-analytics-section";
import { PendingTasksPopover } from "@/components/admin/pending-tasks-popover";
import { setupSteps } from "@/components/admin/setup-steps";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
} from "@/domain/entities/sales-analytics";
import {
  cashShiftRepository,
  categoryRepository,
  inventoryRepository,
  productRepository,
  receivingRepository,
  salesAnalyticsRepository,
  sampleSalesAnalyticsRepository,
  supplierRepository,
} from "@/infrastructure/repositories";

// Setup steps left and till shifts to review, behind one icon by the title.
async function PendingSection() {
  const [progress, cash] = await Promise.all([
    getSetupProgressUseCase({
      categories: categoryRepository,
      suppliers: supplierRepository,
      products: productRepository,
      inventory: inventoryRepository,
    }),
    cashShiftRepository.countByStatus(),
  ]);
  return <PendingTasksPopover steps={setupSteps(progress)} cash={cash} />;
}

async function LowStockSection() {
  const [alerts, restock] = await Promise.all([
    getLowStockAlertsUseCase(inventoryRepository),
    getRestockSuggestionsUseCase({ inventory: inventoryRepository, receiving: receivingRepository }),
  ]);
  return <LowStockCard alerts={alerts} restock={restock} />;
}

async function ExpiringSection() {
  const { lots, todayKey } = await getExpiringLotsUseCase(inventoryRepository);
  return <ExpiringLotsPanel lots={lots} todayKey={todayKey} limit={5} />;
}

// "?ejemplo=1" swaps in made-up sales so the admin can preview the section
// before the store has real ones (the page says so clearly).
async function AnalyticsSection({ period, demo }: { period: AnalyticsPeriod; demo: boolean }) {
  const report = await getSalesAnalyticsUseCase(
    demo ? sampleSalesAnalyticsRepository : salesAnalyticsRepository,
    period,
  );
  return <SalesAnalyticsSection report={report} demo={demo} />;
}

export default async function AdminDashboardPage({ searchParams }: PageProps<"/admin">) {
  const { periodo, ejemplo } = await searchParams;
  const period: AnalyticsPeriod = ANALYTICS_PERIODS.includes(periodo as AnalyticsPeriod)
    ? (periodo as AnalyticsPeriod)
    : "7d";
  const demo = ejemplo === "1";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
          <p className="text-muted-foreground">
            Gestiona Corpac-Hco y mira cómo van tus ventas.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* Made-up sales on screen: the only way back is here. */}
          {demo && (
            <Button
              size="sm"
              variant="outline"
              nativeButton={false}
              render={<Link href={`/admin?periodo=${period}#analisis`} scroll={false} />}
            >
              <XIcon data-icon="inline-start" />
              Salir del ejemplo
            </Button>
          )}
          <Suspense fallback={null}>
            <PendingSection />
          </Suspense>
        </div>
      </div>
      <Suspense fallback={null}>
        <LowStockSection />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-[40rem] rounded-xl" />}>
        <AnalyticsSection period={period} demo={demo} />
      </Suspense>
      <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
        <ExpiringSection />
      </Suspense>
    </div>
  );
}
