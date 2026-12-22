import { displayLocationName } from "@/domain/services/location-display";
import Link from "next/link";
import { Suspense } from "react";
import { getDailyCountUseCase } from "@/application/use-cases/inventory/daily-count";
import { listAllProductsUseCase } from "@/application/use-cases/products/list-products";
import { listPresentationsUseCase } from "@/application/use-cases/products/save-presentation";
import { DailyCountForm } from "@/components/warehouse/daily-count-form";
import { Skeleton } from "@/components/ui/skeleton";
import {
  dailyCountRepository,
  inventoryRepository,
  presentationRepository,
  productRepository,
} from "@/infrastructure/repositories";
import { cn } from "@/lib/utils";

async function CountContent({ locationParam }: { locationParam: unknown }) {
  const locations = await inventoryRepository.listLocations();
  // The shop floor by default: that's where things sell and go missing.
  const location =
    locations.find((l) => l.id === Number(locationParam)) ??
    locations.find((l) => l.kind === "store") ??
    locations[0];
  const [{ suggested, others }, catalog, presentations] = await Promise.all([
    getDailyCountUseCase(dailyCountRepository, location.id),
    listAllProductsUseCase(productRepository),
    listPresentationsUseCase(presentationRepository),
  ]);
  // The codes of everything at this location: scanning a product that isn't
  // on today's list adds it.
  const today = new Set([...suggested, ...others].map((p) => p.productId));
  const codes = [
    ...catalog.flatMap((p) =>
      today.has(p.id) && p.barcode ? [{ barcode: p.barcode, productId: p.id, units: 1 }] : [],
    ),
    ...presentations.flatMap((p) =>
      today.has(p.productId) && p.isActive && p.barcode
        ? [{ barcode: p.barcode, productId: p.productId, units: p.unitsTotal }]
        : [],
    ),
  ];

  return (
    <div className="flex flex-col gap-4">
      {/* Segmented, full width: easy to hit with a thumb. */}
      <nav
        aria-label="Dónde cuentas"
        className="grid gap-1 rounded-xl bg-muted p-1"
        style={{ gridTemplateColumns: `repeat(${locations.length}, minmax(0, 1fr))` }}
      >
        {locations.map((l) => (
          <Link
            key={l.id}
            href={`/almacen/conteo?ubicacion=${l.id}`}
            aria-current={l.id === location.id ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center justify-center rounded-lg px-2 text-center text-sm font-medium transition-colors",
              l.id === location.id
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {displayLocationName(l.name)}
          </Link>
        ))}
      </nav>
      <DailyCountForm
        // Remount when switching location: fresh entries.
        key={location.id}
        locationId={location.id}
        locationName={displayLocationName(location.name)}
        products={suggested}
        others={others}
        codes={codes}
      />
    </div>
  );
}

export default async function DailyCountPage({
  searchParams,
}: PageProps<"/almacen/conteo">) {
  const { ubicacion } = await searchParams;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h1 className="font-heading text-xl font-semibold">CheckList del día</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <CountContent locationParam={ubicacion} />
      </Suspense>
    </div>
  );
}
