import { CupSodaIcon, PackageIcon, PlusIcon, StoreIcon } from "lucide-react";
import { Suspense } from "react";
import { listLocationsUseCase } from "@/application/use-cases/locations/manage-locations";
import { LocationCard } from "@/components/admin/locations/location-card";
import { LocationForm } from "@/components/admin/locations/location-form";
import { PageHeader } from "@/components/admin/page-header";
import {
  ClearFilters,
  ExportButton,
  FilterBar,
  NoResults,
  SearchFilter,
  SelectFilter,
  StatusFilter,
} from "@/components/admin/table-filters";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import { locationRepository } from "@/infrastructure/repositories";
import {
  filterLocations,
  isFilteringLocations,
  LOCATION_KIND_FILTER_OPTIONS,
  type LocationFilters,
  parseLocationFilters,
} from "@/lib/location-filters";

const number = new Intl.NumberFormat("es-PE");

async function LocationsContent({ filters }: { filters: LocationFilters }) {
  const locations = await listLocationsUseCase(locationRepository);
  const filtering = isFilteringLocations(filters);
  const visible = filterLocations(locations, filters);
  const points = locations.filter((l) => l.isActive && l.kind !== "warehouse");
  const machines = points.filter((l) => l.kind === "vending").length;
  const unitsOut = points.reduce((sum, l) => sum + Math.max(l.stockUnits, 0), 0);
  const canCreateStore = !locations.some((l) => l.kind === "store");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Ubicaciones"
        description="Los lugares donde vendes: el quiosco y las máquinas expendedoras. La mercadería sale de Almacén-Home hacia ellos."
        action={
          <LocationForm
            canCreateStore={canCreateStore}
            trigger={
              <Button>
                <PlusIcon data-icon="inline-start" />
                Nueva ubicación
              </Button>
            }
          />
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Summary icon={StoreIcon} label="Puntos de venta activos" value={number.format(points.length)} />
        <Summary icon={CupSodaIcon} label="Máquinas expendedoras" value={number.format(machines)} />
        <Summary icon={PackageIcon} label="Unidades en los puntos" value={number.format(unitsOut)} />
      </div>

      <FilterBar>
        <SearchFilter placeholder="Buscar por nombre, dirección o código" />
        <SelectFilter
          param="tipo"
          label="Filtrar por tipo"
          allLabel="Todos los tipos"
          options={LOCATION_KIND_FILTER_OPTIONS}
        />
        <StatusFilter />
        <ClearFilters href="/admin/ubicaciones" active={filtering} />
        <ExportButton href="/api/admin/locations/export" disabled={visible.length === 0} />
      </FilterBar>

      {visible.length === 0 ? (
        <NoResults href="/admin/ubicaciones" />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((location) => (
            <LocationCard key={location.id} location={location} />
          ))}
        </div>
      )}
    </div>
  );
}

function Summary({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" />
      </span>
      <div className="flex flex-col">
        <span className="text-2xl leading-none font-semibold tabular-nums">{value}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

export default async function LocationsPage({ searchParams }: PageProps<"/admin/ubicaciones">) {
  const filters = parseLocationFilters(await searchParams);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LocationsContent filters={filters} />
    </Suspense>
  );
}
