import { ArrowLeftIcon, PackageCheckIcon } from "lucide-react";
import Link from "next/link";
import { listIncomingTransfersUseCase } from "@/application/use-cases/inventory/receive-transfer";
import { EmptyState } from "@/components/empty-state";
import { IncomingChecklist } from "@/components/pos/incoming-checklist";
import { ReceivedTransfersTable } from "@/components/pos/received-transfers-table";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/infrastructure/auth/guards";
import { inventoryRepository, receivingRepository } from "@/infrastructure/repositories";
import { cn } from "@/lib/utils";

// The till's transfers, in two tabs: what Almacén-Home sent and is waiting
// to be checked (a checklist per transfer) and the history of what was
// received (a paged table).
export default async function CashierTransfersPage({ searchParams }: PageProps<"/pos/traslados">) {
  await requirePagePermission("sell");
  const [incoming, received, locations] = await Promise.all([
    listIncomingTransfersUseCase(receivingRepository),
    receivingRepository.listTransfers(200, { status: ["received", "received_with_shortage"] }),
    inventoryRepository.listLocations(),
  ]);
  // Only what goes to the kiosk (machines have no cashier to check them).
  const kioskIds = new Set(locations.filter((l) => l.kind === "store").map((l) => l.id));
  const history = received.filter((t) => kioskIds.has(t.toLocationId));
  const { tab: requested } = await searchParams;
  // Pending first when there is something to check.
  const tab = requested === "recibidos" || (requested !== "por-recibir" && incoming.length === 0)
    ? "recibidos"
    : "por-recibir";

  const tabs = [
    { key: "por-recibir", label: "Por recibir", count: incoming.length },
    { key: "recibidos", label: "Recibidos", count: history.length },
  ] as const;

  return (
    <div className="min-h-full bg-muted/40">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-heading text-xl font-semibold">Traslados</h1>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/pos" />}>
            <ArrowLeftIcon data-icon="inline-start" />
            Volver a caja
          </Button>
        </div>

        <nav aria-label="Traslados" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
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
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs font-bold tabular-nums",
                  t.key === "por-recibir" && t.count > 0 ? "bg-amber-500 text-white" : "bg-muted-foreground/15",
                )}
              >
                {t.count}
              </span>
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
        ) : (
          <ReceivedTransfersTable transfers={history} />
        )}
      </div>
    </div>
  );
}
