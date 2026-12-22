import { listShiftsUseCase } from "@/application/use-cases/cash/cash-shifts";
import { CASH_SHIFT_STATUS_LABELS } from "@/domain/entities/cash-shift";
import { salesStillSyncing, shiftDifferences } from "@/domain/services/cash-shift";
import { round2 } from "@/domain/value-objects/money";
import { storeDateKey, storeDayRange } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { buildXlsx, exportDateTime, xlsxResponse, type XlsxColumn } from "@/infrastructure/export/xlsx";
import { cashShiftRepository } from "@/infrastructure/repositories";
import { parseDateRange } from "@/lib/date-range";

// Up to a year at once, like the other reports.
const MAX_DAYS = 366;

// Differences are counted − expected: negative = money missing.
const COLUMNS: XlsxColumn[] = [
  { header: "N° de turno", width: 9 },
  { header: "Cajero", width: 26 },
  { header: "Apertura (fecha y hora)", width: 18 },
  { header: "Cierre (fecha y hora)", width: 18 },
  { header: "Estado", width: 12 },
  { header: "Efectivo inicial (S/)", width: 12 },
  { header: "Ventas en efectivo (S/)", width: 12 },
  { header: "Entradas de efectivo (S/)", width: 12 },
  { header: "Salidas de efectivo (S/)", width: 12 },
  { header: "Efectivo esperado (S/)", width: 12 },
  { header: "Efectivo contado (S/)", width: 12 },
  { header: "Diferencia efectivo (S/) (− falta / + sobra)", width: 16 },
  { header: "Yape/Plin esperado (S/)", width: 12 },
  { header: "Yape/Plin contado (S/)", width: 12 },
  { header: "Diferencia Yape/Plin (S/) (− falta / + sobra)", width: 16 },
  { header: "Tarjeta esperado (S/)", width: 12 },
  { header: "Tarjeta contado (S/)", width: 12 },
  { header: "Diferencia tarjeta (S/) (− falta / + sobra)", width: 16 },
  { header: "Total vendido (S/)", width: 12 },
  { header: "Ventas aún sin sincronizar", width: 12 },
  { header: "Nota del cajero al cerrar", width: 30 },
  { header: "Revisado por", width: 22 },
  { header: "Fecha de revisión", width: 18 },
  { header: "Nota de la revisión", width: 30 },
];

// The cash closures of ?from=&to= (store days), one row per shift: what it
// opened with, what should have been there and what was counted.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const today = storeDateKey(new Date());
  const { from, to } = parseDateRange(Object.fromEntries(new URL(request.url).searchParams), today);
  const days = (new Date(to).getTime() - new Date(from).getTime()) / 86_400_000 + 1;
  if (days > MAX_DAYS) return new Response("Rango demasiado largo (máximo un año)", { status: 400 });

  const shifts = await listShiftsUseCase(
    cashShiftRepository,
    storeDayRange(from).from,
    storeDayRange(to).to,
  );

  const rows = shifts.map((s) => {
    const counted = s.counted;
    const diff = counted ? shiftDifferences(counted, s.expected) : null;
    const t = s.totals;
    return [
      s.id,
      s.cashierName,
      exportDateTime(s.openedAt),
      s.closedAt ? exportDateTime(s.closedAt) : "Sigue abierta",
      CASH_SHIFT_STATUS_LABELS[s.status],
      t.openingCash,
      t.cashSales,
      t.cashIn,
      t.cashOut,
      s.expected.cash,
      counted?.cash ?? null,
      diff?.cash ?? null,
      s.expected.yape,
      counted?.yape ?? null,
      diff?.yape ?? null,
      s.expected.card,
      counted?.card ?? null,
      diff?.card ?? null,
      round2(t.cashSales + t.yapeSales + t.cardSales),
      salesStillSyncing(s.reportedSales, s.syncedSales),
      s.closeNote,
      s.reviewedByName,
      exportDateTime(s.reviewedAt),
      s.reviewNote,
    ];
  });

  const workbook = await buildXlsx("Cierres de caja", COLUMNS, rows);
  return xlsxResponse(workbook, `cierres-de-caja-${from}_${to}`);
}
