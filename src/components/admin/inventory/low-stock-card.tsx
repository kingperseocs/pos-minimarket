import { AlertTriangleIcon, ArrowRightIcon, StoreIcon, TruckIcon } from "lucide-react";
import Link from "next/link";
import { StockBadge } from "@/components/stock-state";
import type { StockAlert } from "@/domain/services/stock-alert";
import { StockLegend } from "@/components/stock-legend";
import { QuickRestock, type RestockData } from "./quick-restock";

// Dashboard: "Se están acabando: N en Corpac-Hco · M en Almacén-Home". What
// runs out at Corpac-Hco is asked of the Almacén right here; what runs out
// at the Almacén goes to the supplier.
export function LowStockCard({ alerts, restock }: { alerts: StockAlert[]; restock?: RestockData }) {
  if (alerts.length === 0) return null;
  const store = alerts.filter((a) => a.place === "store");
  const warehouse = alerts.filter((a) => a.place === "warehouse");
  return (
    <section className="rounded-xl border border-amber-300/70 bg-amber-50/60 p-4 dark:border-amber-500/30 dark:bg-amber-500/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <AlertTriangleIcon className="size-5 text-amber-600" aria-hidden />
          Se están acabando
          <span className="text-sm font-normal text-muted-foreground">
            {store.length} en Corpac-Hco · {warehouse.length} en Almacén-Home
          </span>
          <StockLegend showLevelsLink />
        </h2>
        <Link
          href="/admin/inventory?estado=por-acabarse"
          className="flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver en inventario
          <ArrowRightIcon className="size-4" />
        </Link>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        {restock && restock.items.length > 0 ? (
          <QuickRestock data={restock} max={5} />
        ) : (
          <Column icon={StoreIcon} title="Reponer en Corpac-Hco" alerts={store} />
        )}
        <Column icon={TruckIcon} title="Pedir al proveedor" alerts={warehouse} />
      </div>
    </section>
  );
}

function Column({ icon: Icon, title, alerts }: { icon: typeof StoreIcon; title: string; alerts: StockAlert[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        <Icon className="size-4" aria-hidden />
        {title}
      </h3>
      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todo en orden.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {alerts.slice(0, 5).map((a) => (
            <li key={a.productId} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{a.productName}</span>
              <StockBadge state={a.state} units={Math.max(a.units, 0)} className="shrink-0" />
            </li>
          ))}
          {alerts.length > 5 && <li className="text-xs text-muted-foreground">y {alerts.length - 5} más</li>}
        </ul>
      )}
    </div>
  );
}
