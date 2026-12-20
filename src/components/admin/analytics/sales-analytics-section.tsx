import { BanknoteIcon, ChartColumnIcon, FlaskConicalIcon, ReceiptIcon, ShoppingBagIcon, TrendingUpIcon } from "lucide-react";
import Link from "next/link";
import type { SalesAnalyticsReport } from "@/application/use-cases/dashboard/sales-analytics";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { PAYMENT_TYPE_LABELS } from "@/domain/entities/sale";
import {
  ANALYTICS_PERIOD_LABELS,
  ANALYTICS_PERIODS,
  type AnalyticsPeriod,
} from "@/domain/entities/sales-analytics";
import { averageTicket, formatHourRange, percentOf } from "@/domain/services/sales-insights";
import { formatSoles } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ChartCard, DataTableView, LegendItem } from "./chart-card";
import { KpiTile } from "./headline";
import { HourlyChart } from "./hourly-chart";
import { PaymentSplit } from "./payment-split";
import { RankedBars } from "./ranked-bars";
import { TrendChart } from "./trend-chart";

function periodHref(period: AnalyticsPeriod, demo: boolean) {
  const params = new URLSearchParams({ periodo: period });
  if (demo) params.set("ejemplo", "1");
  return `/admin?${params}#analisis`;
}

// One row above everything it scopes: every number below follows it.
function PeriodFilter({ current, demo }: { current: AnalyticsPeriod; demo: boolean }) {
  return (
    <nav
      aria-label="Periodo del análisis"
      className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:inline-grid sm:grid-cols-4"
    >
      {ANALYTICS_PERIODS.map((period) => (
        <Link
          key={period}
          href={periodHref(period, demo)}
          scroll={false}
          aria-current={period === current ? "page" : undefined}
          className={cn(
            "rounded-md px-3 py-1.5 text-center text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
            period === current && "bg-background text-foreground shadow-xs",
          )}
        >
          {ANALYTICS_PERIOD_LABELS[period]}
        </Link>
      ))}
    </nav>
  );
}

function Muted({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function SalesAnalyticsSection({
  report,
  demo,
}: {
  report: SalesAnalyticsReport;
  demo: boolean;
}) {
  const periodName = ANALYTICS_PERIOD_LABELS[report.period];
  const categoryTotal = report.categories.reduce((sum, c) => sum + c.revenue, 0);
  const topCategory = report.categories[0];
  const topPayment = report.payments[0];
  const paymentTotal = report.payments.reduce((sum, p) => sum + p.revenue, 0);
  const pointLabel = report.trend.unit === "hour" ? "Hora" : "Día";

  return (
    <section id="analisis" className="flex scroll-mt-20 flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold">
          <ChartColumnIcon className="size-5 text-primary" aria-hidden />
          Análisis de ventas
        </h2>
        <PeriodFilter current={report.period} demo={demo} />
      </div>

      {report.isEmpty && !demo ? (
        <EmptyState
          icon={ChartColumnIcon}
          title={`Sin ventas en «${periodName}»`}
          description={`Tampoco hubo ventas antes (${report.previousLabel}). Prueba otro periodo arriba. Cuando haya ventas verás aquí si Corpac-Hco vende más o menos, tus horas fuertes y tus productos estrella, explicado en frases simples.`}
          action={
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href={periodHref("7d", true)} scroll={false} />}
            >
              <FlaskConicalIcon data-icon="inline-start" />
              Ver un ejemplo con datos de muestra
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
            <KpiTile
              label="Ventas"
              icon={BanknoteIcon}
              tone="emerald"
              value={formatSoles(report.current.revenue)}
              change={report.changes.revenue}
              about="Todo lo que cobraste en caja en este periodo, sumando efectivo, Yape y tarjeta."
              previousValue={report.previous.orders > 0 ? formatSoles(report.previous.revenue) : null}
              previousLabel={report.previousLabel}
            />
            <KpiTile
              label="Compras atendidas"
              icon={ShoppingBagIcon}
              tone="sky"
              value={String(report.current.orders)}
              change={report.changes.orders}
              about="Cuántas veces cobraste: cada cliente que pasó por caja cuenta como una compra, lleve uno o diez productos."
              previousValue={report.previous.orders > 0 ? String(report.previous.orders) : null}
              previousLabel={report.previousLabel}
            />
            <KpiTile
              label="Gasto promedio por cliente"
              icon={ReceiptIcon}
              tone="violet"
              value={formatSoles(report.averageTicket)}
              change={report.changes.averageTicket}
              about="Cuánto gasta en promedio cada cliente: las ventas divididas entre las compras atendidas."
              previousValue={
                report.previous.orders > 0 ? formatSoles(averageTicket(report.previous)) : null
              }
              previousLabel={report.previousLabel}
            />
            <KpiTile
              label="Ganancia aproximada"
              icon={TrendingUpIcon}
              tone="amber"
              value={report.current.profit === null ? "—" : formatSoles(report.current.profit)}
              change={report.changes.profit}
              about={
                report.current.profit === null
                  ? "Lo que te queda después de pagar la mercadería. Para calcularla, registra el precio de compra de tus productos."
                  : "Lo que te queda: las ventas menos lo que te costó la mercadería vendida (sin contar alquiler ni sueldos)."
              }
              previousValue={
                report.previous.profit !== null && report.previous.orders > 0
                  ? formatSoles(report.previous.profit)
                  : null
              }
              previousLabel={report.previousLabel}
            />
          </div>

          <ChartCard
            title={report.period === "today" ? "¿Cómo van las ventas de hoy?" : "¿Cómo van tus ventas día a día?"}
            takeaway={`Si la línea azul va por encima de la gris, estás vendiendo más que ${report.previousLabel}.${
              report.trend.points.at(-1)?.partial
                ? ` El tramo punteado es ${report.trend.unit === "hour" ? "la hora actual" : "hoy"}, que aún no termina.`
                : ""
            }`}
            about={
              <>
                <p>
                  Cada punto es lo que cobraste {report.trend.unit === "hour" ? "en esa hora" : "ese día"}.
                  La línea azul es «{periodName}» y la gris es {report.previousLabel}, para que compares.
                </p>
                <p>El tramo punteado es {report.trend.unit === "hour" ? "la hora" : "el día"} en curso: todavía puede subir.</p>
              </>
            }
            legend={
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <LegendItem color="var(--viz-1)" label={periodName} />
                <LegendItem color="var(--viz-previous)" label={`Antes (${report.previousLabel})`} />
              </div>
            }
            table={
              <DataTableView
                columns={[pointLabel, periodName, "Antes"]}
                rows={report.trend.points.map((p) => [
                  p.longLabel,
                  formatSoles(p.current),
                  p.previous === null ? "—" : formatSoles(p.previous),
                ])}
              />
            }
          >
            <TrendChart
              points={report.trend.points}
              currentLabel={periodName}
              previousLabel="Antes"
            />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            {report.period !== "today" && (
              <ChartCard
                title="¿A qué hora vendes más?"
                takeaway={
                  report.peakHour !== null
                    ? `Tu hora fuerte es ${formatHourRange(report.peakHour)} (barra azul oscuro). Ten la caja con sencillo y los estantes llenos a esa hora.`
                    : undefined
                }
                about={
                  <p>
                    Suma lo que vendiste en cada hora del día durante todo el periodo. La barra más
                    oscura es tu hora fuerte: la que más dinero dejó.
                  </p>
                }
                table={
                  <DataTableView
                    columns={["Hora", "Ventas", "Compras"]}
                    rows={report.hourly.map((h) => [
                      formatHourRange(h.hour),
                      formatSoles(h.revenue),
                      h.orders,
                    ])}
                  />
                }
              >
                {report.hourly.length > 0 ? (
                  <HourlyChart hourly={report.hourly} peakHour={report.peakHour} />
                ) : (
                  <Muted>Sin ventas en este periodo.</Muted>
                )}
              </ChartCard>
            )}

            <ChartCard
              title="¿Cómo te pagan?"
              takeaway={
                topPayment
                  ? `${percentOf(topPayment.revenue, paymentTotal)}% del dinero entró por ${PAYMENT_TYPE_LABELS[topPayment.paymentType]}.`
                  : undefined
              }
              about={
                <p>
                  Reparte lo cobrado según cómo te pagaron: efectivo, Yape/Plin o tarjeta. El
                  porcentaje es la parte del total que entró por cada medio.
                </p>
              }
            >
              {report.payments.length > 0 ? (
                <PaymentSplit payments={report.payments} />
              ) : (
                <Muted>Sin ventas en este periodo.</Muted>
              )}
            </ChartCard>

            <ChartCard
              title="Tus productos estrella"
              takeaway="Los 5 productos que más dinero te dejaron. Que nunca falten en el estante."
              about={
                <p>
                  Los productos ordenados por el dinero que dejaron en el periodo, no por la cantidad
                  vendida. Al lado de cada uno ves cuántas unidades salieron y qué parte de tus ventas
                  representa.
                </p>
              }
            >
              {report.topProducts.length > 0 ? (
                <RankedBars
                  total={report.current.revenue}
                  items={report.topProducts.map((p) => ({
                    key: p.productId,
                    label: p.name,
                    value: p.revenue,
                    detail: `${p.units} ${p.units === 1 ? "unidad" : "unidades"}`,
                  }))}
                />
              ) : (
                <Muted>Sin ventas en este periodo.</Muted>
              )}
            </ChartCard>

            <ChartCard
              title="Ventas por categoría"
              takeaway={
                topCategory
                  ? `${topCategory.name} aporta el ${percentOf(topCategory.revenue, categoryTotal)}% de lo que vendes.`
                  : undefined
              }
              about={
                <p>
                  Cuánto vendiste de cada categoría de productos y qué parte del total representa. Se
                  muestran las 6 categorías que más venden.
                </p>
              }
            >
              {report.categories.length > 0 ? (
                <RankedBars
                  items={report.categories.slice(0, 6).map((c) => ({
                    key: c.categoryId,
                    label: c.name,
                    value: c.revenue,
                  }))}
                  total={categoryTotal}
                />
              ) : (
                <Muted>Sin ventas en este periodo.</Muted>
              )}
            </ChartCard>
          </div>
        </>
      )}
    </section>
  );
}
