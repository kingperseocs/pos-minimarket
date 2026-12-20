import { COUNTER_MOVEMENT_LABELS, type CounterMovement } from "@/domain/entities/inventory";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";
import { cn } from "@/lib/utils";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

// Kardex of the kiosk's counter (mostrador): every unit that went on or off
// display, with the balance after it. No costs: the cashier sees it too.
export function CounterKardex({
  movements,
  showProduct = true,
}: {
  movements: CounterMovement[];
  showProduct?: boolean;
}) {
  if (movements.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay movimientos del mostrador.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground uppercase">
          <tr>
            <th className="px-3 py-2 font-medium">Fecha</th>
            {showProduct && <th className="px-3 py-2 font-medium">Producto</th>}
            <th className="px-3 py-2 font-medium">Movimiento</th>
            <th className="px-3 py-2 text-right font-medium">Entra</th>
            <th className="px-3 py-2 text-right font-medium">Sale</th>
            <th className="px-3 py-2 text-right font-medium">Saldo</th>
            <th className="px-3 py-2 font-medium">Hecho por</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {movements.map((m) => (
            <tr key={m.id}>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">{dateTimeFormat.format(m.occurredAt)}</td>
              {showProduct && <td className="px-3 py-2">{m.productName}</td>}
              <td className="px-3 py-2">
                {COUNTER_MOVEMENT_LABELS[m.type]}
                {m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}
              </td>
              <td className={cn("px-3 py-2 text-right tabular-nums", m.qtyDelta > 0 && "font-medium text-emerald-700 dark:text-emerald-400")}>
                {m.qtyDelta > 0 ? m.qtyDelta : ""}
              </td>
              <td className={cn("px-3 py-2 text-right tabular-nums", m.qtyDelta < 0 && "font-medium text-rose-700 dark:text-rose-400")}>
                {m.qtyDelta < 0 ? -m.qtyDelta : ""}
              </td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums">{m.balanceAfter}</td>
              <td className="px-3 py-2 text-muted-foreground">{m.actorName ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
