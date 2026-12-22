import { ArrowLeftIcon, PackageCheckIcon } from "lucide-react";
import Link from "next/link";
import { listIncomingTransfersUseCase } from "@/application/use-cases/inventory/receive-transfer";
import { getRestockSuggestionsUseCase } from "@/application/use-cases/inventory/transfer-requests";
import { loadTransferFormData } from "@/components/admin/inventory/form-data";
import { RestockRequestForm } from "@/components/admin/inventory/restock-request-form";
import { EmptyState } from "@/components/empty-state";
import { MyRequestsList } from "@/components/pos/my-requests-list";
import { IncomingChecklist } from "@/components/pos/incoming-checklist";
import { ReceivedTransfersTable } from "@/components/pos/received-transfers-table";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/infrastructure/auth/guards";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";
import { cn } from "@/lib/utils";

type Tab = "por-recibir" | "pedir" | "pedidos" | "recibidos";
const TABS: Tab[] = ["por-recibir", "pedir", "pedidos", "recibidos"];

// The till's transfers: what Almacén-Home sent and is waiting to be checked,
// asking it for what is running out (the same list the admin sees), the
// till's requests and the history of what was received.
export default async function CashierTransfersPage({ searchParams }: PageProps<"/pos/traslados">) {
  const user = await requirePagePermission("sell");
  const [incoming, received, locations, requests] = await Promise.all([
    listIncomingTransfersUseCase(receivingRepository),
    receivingRepository.listTransfers(200, { status: ["received", "received_with_shortage"] }),
    inventoryRepository.listLocations(),
    receivingRepository.listTransferRequests(50),
  ]);
  // Only what goes to the kiosk (machines have no cashier to check them).
  const kioskIds = new Set(locations.filter((l) => l.kind === "store").map((l) => l.id));
  const history = received.filter((t) => kioskIds.has(t.toLocationId));
  const kioskRequests = requests.filter((r) => kioskIds.has(r.toLocationId));
  const pendingRequests = kioskRequests.filter((r) => r.status === "pending").length;
  const { tab: requested } = await searchParams;
  // Pending first when there is something to check; else what to ask for.
  const tab: Tab = TABS.includes(requested as Tab)
    ? (requested as Tab)
    : incoming.length > 0
      ? "por-recibir"
      : "pedir";

  const tabs = [
    { key: "por-recibir", label: "Por recibir", count: incoming.length, alert: incoming.length > 0 },
    { key: "pedir", label: "Pedir", count: null, alert: false },
    { key: "pedidos", label: "Mis pedidos", count: pendingRequests, alert: false },
    { key: "recibidos", label: "Recibidos", count: history.length, alert: false },
  ] as const;

  return (
    <div className="min-h-full bg-muted/40">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-heading text-xl font-semibold">Traslados</h1>
          <Button
            variant="outline"
            size="sm"
            className="hidden md:inline-flex"
            nativeButton={false}
            render={<Link href="/pos" />}
          >
            <ArrowLeftIcon data-icon="inline-start" />
            Volver a caja
          </Button>
        </div>

        <nav aria-label="Traslados" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-4">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`/pos/traslados?tab=${t.key}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors",
                tab === t.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {t.count !== null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs font-bold tabular-nums",
                    t.alert ? "bg-amber-500 text-white" : "bg-muted-foreground/15",
                  )}
                >
                  {t.count}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {tab === "por-recibir" ? (
          <section className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Cuenta lo que llegó de Almacén-Home y confírmalo. Hasta entonces esos productos{" "}
              <strong className="text-foreground">no se venden</strong> en caja; si falta algo, anótalo y el
              administrador recibe el aviso.
            </p>
            {incoming.length === 0 ? (
              <EmptyState
                icon={PackageCheckIcon}
                title="No hay traslados por recibir"
                description="Cuando Almacén-Home despache mercadería, aparecerá aquí y el botón Traslados se pondrá ámbar."
              />
            ) : (
              <IncomingChecklist transfers={incoming} />
            )}
          </section>
        ) : tab === "pedir" ? (
          <RequestTab />
        ) : tab === "pedidos" ? (
          <MyRequestsList requests={kioskRequests} userId={user.id} />
        ) : (
          <ReceivedTransfersTable transfers={history} />
        )}
      </div>
    </div>
  );
}

// "Pedir a Almacén-Home" for the kiosk: what is running out comes listed
// with its suggested quantity and pack; the cashier adjusts and sends.
async function RequestTab() {
  const { products, destinations } = await loadTransferFormData();
  const kiosk = destinations.find((d) => d.kind === "store") ?? null;
  if (!kiosk || products.length === 0) {
    return (
      <EmptyState
        icon={PackageCheckIcon}
        title="Almacén-Home está vacío"
        description="No hay nada que pedirle al almacenero todavía. Avísale al administrador."
      />
    );
  }
  const restock = await getRestockSuggestionsUseCase(
    { inventory: inventoryRepository, receiving: receivingRepository },
    kiosk.id,
  );
  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Lo que se está acabando ya viene en la lista con la cantidad sugerida. Ajusta cuánto y en qué
        (unidades, paquetes o cajas) y envíalo: el almacenero lo prepara y lo despacha.
      </p>
      <RestockRequestForm
        products={products}
        destinations={[kiosk]}
        destinationId={kiosk.id}
        items={restock.items}
        afterSubmitHref="/pos/traslados?tab=pedidos"
        destinationHref={null}
        canReceiveGoods={false}
      />
    </section>
  );
}
