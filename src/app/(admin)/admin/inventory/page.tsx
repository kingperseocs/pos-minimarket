import { displayLocationName } from "@/domain/services/location-display";
import {
  ArrowRightLeftIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  GaugeIcon,
  PackageOpenIcon,
  PackagePlusIcon,
  ScaleIcon,
  TriangleAlertIcon,
  TruckIcon,
  WarehouseIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listCountItemsUseCase } from "@/application/use-cases/inventory/daily-count";
import { listDiscrepanciesUseCase } from "@/application/use-cases/inventory/discrepancies";
import {
  getExpiringLotsUseCase,
  getInventoryUseCase,
} from "@/application/use-cases/inventory/get-inventory";
import { ExpiringLotsPanel } from "@/components/admin/inventory/expiring-lots-panel";
import { InventoryTable } from "@/components/admin/inventory/inventory-table";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import {
  counterRepository,
  dailyCountRepository,
  inventoryRepository,
  receivingRepository,
} from "@/infrastructure/repositories";


const SECTIONS = [
  { href: "/admin/inventory/ingresos", label: "Ingresos", icon: TruckIcon },
  { href: "/admin/inventory/traslados", label: "Traslados", icon: ArrowRightLeftIcon },
  { href: "/admin/inventory/diferencias", label: "Diferencias", icon: ScaleIcon },
  { href: "/admin/inventory/conteos", label: "CheckList", icon: ClipboardCheckIcon },
  { href: "/admin/inventory/niveles", label: "Niveles de stock", icon: GaugeIcon },
] as const;

async function InventoryContent({ lowOnly }: { lowOnly: boolean }) {
  const [{ locations, stock }, expiring, gaps, counts, uninvoiced, inTransit, counterStock] = await Promise.all([
    getInventoryUseCase(inventoryRepository),
    getExpiringLotsUseCase(inventoryRepository),
    listDiscrepanciesUseCase(receivingRepository),
    listCountItemsUseCase(dailyCountRepository),
    receivingRepository.countPendingInvoices(),
    receivingRepository.inTransitUnits(),
    counterRepository.listStock().catch(() => []),
  ]);
  // Of Corpac-Hco's units, those on the counter (mostrador).
  const counterOf = new Map(counterStock.map((c) => [c.productId, c.counter]));
  const openGaps = gaps.filter((g) => g.status === "open").length;
  const pendingCounts = counts.filter((c) => c.status === "pending").length;

  const negative = stock.filter(
    (s) => s.trackStock && Object.values(s.byLocation).some((q) => q < 0),
  );
  const tracked = stock.filter((s) => s.trackStock).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inventario"
        description={
          <>
            La mercadería entra a Almacén-Home, pasa a Corpac-Hco y desde ahí se
            vende.
          </>
        }
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              nativeButton={false}
              render={<Link href="/admin/inventory/ingresos/nuevo" />}
            >
              <PackagePlusIcon data-icon="inline-start" />
              Ingresar mercadería
            </Button>
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/admin/inventory/traslados/pedido" />}
            >
              <ClipboardListIcon data-icon="inline-start" />
              Pedir a Almacén-Home
            </Button>
          </div>
        }
      />

      {/* The inventory's sections, as buttons (they wrap on a phone). */}
      <nav aria-label="Secciones de inventario" className="flex flex-wrap gap-2">
        {SECTIONS.map(({ href, label, icon: Icon }) => (
          <Button key={href} variant="outline" size="sm" nativeButton={false} render={<Link href={href} />}>
            <Icon data-icon="inline-start" />
            {label}
          </Button>
        ))}
      </nav>

      {pendingCounts > 0 && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>
            {pendingCounts}{" "}
            {pendingCounts === 1 ? "conteo no coincide" : "conteos no coinciden"}{" "}
            con el sistema
          </AlertTitle>
          <AlertDescription>
            Revísalos antes de ajustar el stock.{" "}
            <Link href="/admin/inventory/conteos" className="underline">
              Revisar conteos
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {uninvoiced > 0 && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>
            {uninvoiced === 1
              ? "1 recepción de Almacén-Home espera su factura"
              : `${uninvoiced} recepciones de Almacén-Home esperan su factura`}
          </AlertTitle>
          <AlertDescription>
            La mercadería ya está en stock, pero falta registrar cuánto se pagó.{" "}
            <Link href="/admin/inventory/ingresos?factura=pendiente" className="underline">
              Registrar facturas
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {openGaps > 0 && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>
            {openGaps} {openGaps === 1 ? "diferencia" : "diferencias"} con la
            factura por resolver
          </AlertTitle>
          <AlertDescription>
            Llegó menos (o más) de lo que dice la factura.{" "}
            <Link href="/admin/inventory/diferencias" className="underline">
              Revisar diferencias
            </Link>
          </AlertDescription>
        </Alert>
      )}

      {negative.length > 0 && (
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>
            {negative.length}{" "}
            {negative.length === 1 ? "producto vendido" : "productos vendidos"}{" "}
            sin stock
          </AlertTitle>
          <AlertDescription>
            {negative.map((s) => s.productName).join(", ")}. Suele indicar un
            traslado o una compra que no se registró. Cuenta el producto para
            corregirlo.
          </AlertDescription>
        </Alert>
      )}

      {stock.length === 0 ? (
        <EmptyState
          icon={PackageOpenIcon}
          title="Aún no hay productos"
          description="Registra tus productos y luego ingresa su mercadería a Almacén-Home."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/admin/products" />}
            >
              Ir a Productos
            </Button>
          }
        />
      ) : (
        <>
          {tracked === 0 && (
            <EmptyState
              icon={WarehouseIcon}
              title="Todavía no hay mercadería registrada"
              description="Registra el primer pedido que llegó con Ingresar mercadería. Después trasládalo a Corpac-Hco para venderlo."
              className="py-8"
            />
          )}
          <ExpiringLotsPanel
            lots={expiring.lots}
            todayKey={expiring.todayKey}
          />
          <InventoryTable
            rows={stock.map((s) => ({
              ...s,
              inTransit: inTransit.get(s.productId) ?? 0,
              counter: counterOf.get(s.productId) ?? 0,
            }))}
            locations={locations.map((l) => ({ id: l.id, name: displayLocationName(l.name), kind: l.kind }))}
            initialLowOnly={lowOnly}
          />
        </>
      )}
    </div>
  );
}

export default async function AdminInventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  const { estado } = await searchParams;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InventoryContent lowOnly={estado === "por-acabarse"} />
    </Suspense>
  );
}
