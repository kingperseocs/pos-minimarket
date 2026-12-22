import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { getCounterOverviewUseCase } from "@/application/use-cases/inventory/counter-stock";
import { CounterKardex } from "@/components/inventory/counter-kardex";
import { CounterRestockList } from "@/components/pos/counter-restock";
import { Button } from "@/components/ui/button";
import { requirePagePermission } from "@/infrastructure/auth/guards";
import { counterRepository } from "@/infrastructure/repositories";
import { cn } from "@/lib/utils";

type Tab = "reponer" | "kardex";

// The kiosk's counter (mostrador): the till sells only what is on it. What
// arrives from Almacén-Home waits in the backroom until the cashier brings
// it out here; every move is in the counter's kardex.
export default async function CounterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePagePermission("sell");
  const { tab: requested, p } = await searchParams;
  const productId = Number(Array.isArray(p) ? p[0] : p) || undefined;
  const [{ items, inBackroom, toRestock }, kardex] = await Promise.all([
    getCounterOverviewUseCase(counterRepository),
    counterRepository.kardex({ productId, limit: 100 }),
  ]);
  const focused = productId === undefined ? undefined : items.find((i) => i.productId === productId);
  // Old links (?tab=todo) and the till's "Pasar al mostrador" land on Reponer.
  const tab: Tab = requested === "kardex" ? "kardex" : "reponer";

  const tabs = [
    { key: "reponer", label: "Reponer", count: toRestock.length },
    { key: "kardex", label: "Kárdex", count: null },
  ] as const;

  return (
    <div className="min-h-full bg-muted/40">
      <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-heading text-xl font-semibold">Mostrador</h1>
            <p className="text-sm text-muted-foreground">
              La caja vende solo lo que está en el mostrador. Lo que llega de Almacén-Home queda en el depósito
              hasta que lo pases aquí.
            </p>
          </div>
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

        <nav aria-label="Mostrador" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={`/pos/mostrador?tab=${t.key}${productId ? `&p=${productId}` : ""}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-center text-sm font-medium transition-colors",
                tab === t.key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
              {t.count !== null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs font-bold tabular-nums",
                    t.count > 0 ? "bg-amber-500 text-white" : "bg-muted-foreground/15",
                  )}
                >
                  {t.count}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {tab === "reponer" ? (
          <CounterRestockList
            key={inBackroom.map((i) => `${i.productId}:${i.backroom}:${i.suggested}`).join(",")}
            items={inBackroom}
            focusId={productId}
          />
        ) : (
          <section className="flex flex-col gap-2">
            {focused && (
              <p className="text-sm">
                Kárdex de <strong>{focused.productName}</strong> ·{" "}
                <Link href="/pos/mostrador?tab=kardex" className="underline">
                  ver todos
                </Link>
              </p>
            )}
            <CounterKardex movements={kardex} showProduct={!focused} />
          </section>
        )}
      </div>
    </div>
  );
}
