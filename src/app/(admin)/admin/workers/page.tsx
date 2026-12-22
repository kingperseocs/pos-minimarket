import { Suspense } from "react";
import { getDiscountPolicyOverviewUseCase } from "@/application/use-cases/discount/discount-policy";
import { listWorkersUseCase } from "@/application/use-cases/workers/manage-workers";
import { PageHeader } from "@/components/admin/page-header";
import {
  DiscountPolicyCard,
  type PolicyView,
} from "@/components/admin/workers/discount-policy-card";
import { HowItWorksPopover } from "@/components/admin/workers/how-it-works-popover";
import { WorkerHistoryExport } from "@/components/admin/workers/worker-history-export";
import { WorkerTable } from "@/components/admin/workers/worker-table";
import {
  ClearFilters,
  FilterBar,
  SearchFilter,
  SelectFilter,
} from "@/components/admin/table-filters";
import { TableSkeleton } from "@/components/layout/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import type { DiscountPolicy } from "@/domain/entities/discount-policy";
import { badgePhotoUrl, WORKER_STATUS_LABELS } from "@/domain/entities/worker";
import { storeDateKey } from "@/domain/value-objects/store-time";
import {
  discountPolicyRepository,
  workerRepository,
} from "@/infrastructure/repositories";
import {
  filterWorkers,
  isFilteringWorkers,
  parseWorkerFilters,
  WORKER_FILTER_STATUSES,
  type WorkerFilters,
} from "@/lib/worker-filters";

function toPolicyView(policy: DiscountPolicy): PolicyView {
  return {
    maxDiscountedUnitsPerDay: policy.maxDiscountedUnitsPerDay,
    pointsPerSol: policy.pointsPerSol,
    redeemPointsPerSol: policy.redeemPointsPerSol,
    minRedeemPoints: policy.minRedeemPoints,
    birthdayGiftMaxAmount: policy.birthdayGiftMaxAmount,
    createdAt: policy.createdAt.toISOString(),
    createdByName: policy.createdByName ?? null,
  };
}

async function WorkersContent({ filters }: { filters: WorkerFilters }) {
  const [{ workers, counts }, policies] = await Promise.all([
    listWorkersUseCase(workerRepository),
    getDiscountPolicyOverviewUseCase(discountPolicyRepository),
  ]);
  const filtering = isFilteringWorkers(filters);
  const visible = filterWorkers(workers, filters);

  return (
    <>
      <DiscountPolicyCard
        active={policies.active && toPolicyView(policies.active)}
        versions={policies.versions.map(toPolicyView)}
      />
      {workers.length > 0 && (
        <FilterBar>
          <SearchFilter placeholder="Buscar por nombre o DNI" />
          <SearchFilter param="empresa" placeholder="Empresa" />
          <SelectFilter
            param="status"
            label="Filtrar por estado"
            allLabel="Todos los estados"
            options={WORKER_FILTER_STATUSES.map((s) => ({
              value: s,
              label: `${WORKER_STATUS_LABELS[s]}s (${counts[s]})`,
            }))}
          />
          <ClearFilters href="/admin/workers" active={filtering} />
          <WorkerHistoryExport today={storeDateKey(new Date())} />
        </FilterBar>
      )}
      <WorkerTable
        key={JSON.stringify(filters)}
        emptyMessage={
          filtering
            ? "Ningún trabajador coincide con estos filtros."
            : "Aún no hay trabajadores registrados."
        }
        workers={visible.map((w) => ({
          id: w.id,
          dni: w.dni,
          fullName: w.fullName,
          nameSource: w.nameSource,
          company: w.company,
          birthDate: w.birthDate,
          badgePhotoUrl: badgePhotoUrl(w.badgePhotoKey),
          status: w.status,
          pendingReason: w.pendingReason,
          pointsBalance: w.pointsBalance,
          registeredByName: w.registeredByName ?? null,
          createdAt: w.createdAt.toISOString(),
        }))}
      />
    </>
  );
}

export default async function AdminWorkersPage({
  searchParams,
}: PageProps<"/admin/workers">) {
  const filters = parseWorkerFilters(await searchParams);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Trabajadores del Aeropuerto"
        description="Personas con descuento por trabajar en el aeropuerto. No son cajeros: son clientes con beneficio."
        action={<HowItWorksPopover />}
      />
      <Suspense
        fallback={
          <>
            <Skeleton className="h-20 rounded-xl" />
            <TableSkeleton />
          </>
        }
      >
        <WorkersContent filters={filters} />
      </Suspense>
    </div>
  );
}
