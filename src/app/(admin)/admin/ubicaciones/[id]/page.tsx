import { displayLocationName } from "@/domain/services/location-display";
import {
  ArrowLeftIcon,
  ArrowRightLeftIcon,
  ClockIcon,
  CupSodaIcon,
  MapPinIcon,
  NavigationIcon,
  PackageIcon,
  PhoneIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { listTransfersUseCase } from "@/application/use-cases/inventory/transfer-stock";
import { LocationEditButton } from "@/components/admin/locations/location-edit-button";
import { LocationKindBadge } from "@/components/admin/locations/location-kind";
import { LocationGallery } from "@/components/admin/locations/location-gallery";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { directionsUrl } from "@/domain/entities/location";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { idSchema } from "@/application/validation/id";
import {
  inventoryRepository,
  locationRepository,
  receivingRepository,
} from "@/infrastructure/repositories";

const number = new Intl.NumberFormat("es-PE");
const dateTime = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

async function LocationDetail({ id }: { id: number }) {
  const [location, { stock }, transfers] = await Promise.all([
    locationRepository.findById(id),
    getInventoryUseCase(inventoryRepository),
    listTransfersUseCase(receivingRepository),
  ]);
  if (!location) notFound();

  const products = stock
    .map((s) => ({ id: s.productId, name: s.productName, category: s.categoryName, units: s.byLocation[id] ?? 0 }))
    .filter((p) => p.units !== 0)
    .sort((a, b) => b.units - a.units);
  const received = transfers.filter((t) => t.toLocationId === id).slice(0, 10);
  const directions = directionsUrl(location);
  const sells = location.kind !== "warehouse";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Volver a Ubicaciones"
          nativeButton={false}
          render={<Link href="/admin/ubicaciones" />}
        >
          <ArrowLeftIcon />
        </Button>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">{displayLocationName(location.name)}</h1>
        <LocationKindBadge kind={location.kind} />
        {!location.isActive && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">Inactiva</span>
        )}
        <div className="ml-auto flex gap-2">
          {directions && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<a href={directions} target="_blank" rel="noopener noreferrer" />}
            >
              <NavigationIcon data-icon="inline-start" />
              Cómo llegar
            </Button>
          )}
          {sells && location.isActive && (
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={`/admin/inventory/traslados/nuevo?a=${location.id}`} />}
            >
              <ArrowRightLeftIcon data-icon="inline-start" />
              Trasladar aquí
            </Button>
          )}
          <LocationEditButton location={location} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <LocationGallery photos={location.photos} kind={location.kind} name={displayLocationName(location.name)} />
        <div className="flex flex-col gap-4">
          {location.description && <p className="text-sm text-muted-foreground">{location.description}</p>}
          <InfoBlock icon={MapPinIcon} title="Ubicación">
            <Row label="Dirección" value={location.address} />
            <Row label="Referencia" value={location.reference} />
            <Row
              label="Coordenadas"
              value={
                location.latitude !== null && location.longitude !== null
                  ? `${location.latitude}, ${location.longitude}`
                  : null
              }
            />
          </InfoBlock>
          {location.kind === "vending" && (
            <InfoBlock icon={CupSodaIcon} title="Máquina">
              <Row label="Código o serie" value={location.machineCode} />
              <Row label="Modelo" value={location.machineModel} />
              <Row label="Canales" value={location.machineChannels?.toString() ?? null} />
            </InfoBlock>
          )}
          <InfoBlock icon={PhoneIcon} title="Contacto">
            <Row label="Encargado" value={location.contactName} />
            <Row
              label="Celular"
              value={location.contactPhone}
              href={location.contactPhone ? `tel:${location.contactPhone.replace(/\s/g, "")}` : undefined}
            />
            <Row label="Horario para reponer" value={location.restockHours} />
          </InfoBlock>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
            <PackageIcon className="size-5 text-primary" />
            Lo que hay aquí
            <span className="text-sm font-normal text-muted-foreground">
              · {number.format(location.stockUnits)} unidades de {number.format(location.stockProducts)} productos
            </span>
          </h2>
          {products.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              Todavía no hay productos en esta ubicación.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Producto</TableHead>
                    <TableHead className="text-right">Unidades</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium">{p.name}</span>
                          <span className="text-xs text-muted-foreground">{p.category}</span>
                        </div>
                      </TableCell>
                      <TableCell
                        className={`text-right tabular-nums ${p.units < 0 ? "text-destructive" : ""}`}
                      >
                        {number.format(p.units)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {sells && (
          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
              <ClockIcon className="size-5 text-primary" />
              Últimos traslados recibidos
            </h2>
            {received.length === 0 ? (
              <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                Aún no se ha llevado mercadería a esta ubicación.
              </p>
            ) : (
              <ol className="flex flex-col gap-2">
                {received.map((t) => {
                  const units = t.lines.reduce((sum, l) => sum + l.units, 0);
                  return (
                    <li key={t.id} className="rounded-xl border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">Traslado #{t.id}</span>
                        <span className="text-xs text-muted-foreground">{dateTime.format(t.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        {number.format(units)} unidades:{" "}
                        {t.lines
                          .slice(0, 3)
                          .map((l) => `${l.productName} (${l.units})`)
                          .join(", ")}
                        {t.lines.length > 3 && ` y ${t.lines.length - 3} más`}
                        {t.createdByName && ` · por ${t.createdByName}`}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function InfoBlock({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 text-primary" />
        {title}
      </h2>
      <dl className="flex flex-col gap-1.5 text-sm">{children}</dl>
    </section>
  );
}

function Row({ label, value, href }: { label: string; value: string | null; href?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">
        {value === null ? (
          <span className="font-normal text-muted-foreground/60">—</span>
        ) : href ? (
          <a href={href} className="text-primary hover:underline">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

export default async function LocationPage({ params }: PageProps<"/admin/ubicaciones/[id]">) {
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LocationDetail id={parsed.data} />
    </Suspense>
  );
}
