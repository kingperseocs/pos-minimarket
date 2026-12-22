"use client";

import Link from "next/link";
import { InfoHint } from "@/components/info-hint";
import { StockBadge } from "@/components/stock-state";
import { STOCK_STATE_LABELS, type StockState } from "@/domain/services/stock-alert";

// Example with a minimum of 10 and a critical level of 4, so each rule
// reads with a real number.
const ROWS: { state: StockState; units: number; rule: string }[] = [
  { state: "ok", units: 15, rule: "Más que el mínimo (ej.: mínimo 10, quedan 15)." },
  { state: "low", units: 8, rule: "El mínimo o menos (ej.: quedan de 10 a 5)." },
  { state: "critical", units: 4, rule: "El nivel crítico o menos (ej.: crítico 4, quedan 4 a 1)." },
  { state: "out", units: 0, rule: "No queda ninguna unidad." },
];
const ALERT_ROWS = ROWS.filter((row) => row.state !== "ok");

// Each product has its own levels; the admin also gets where to change them.
function LevelsNote({ showLink }: { showLink: boolean }) {
  return (
    <p>
      Cada producto tiene su propio mínimo y crítico (si está vacío, usa el de su categoría).
      {showLink && (
        <>
          {" "}
          <Link href="/admin/inventory/niveles" className="font-medium text-foreground underline">
            Configurar niveles
          </Link>
        </>
      )}
    </p>
  );
}

// The (i) that explains the "por acabarse" colours, next to wherever they
// are painted.
export function StockLegend({ showLevelsLink = false }: { showLevelsLink?: boolean }) {
  return (
    <InfoHint title="¿Qué significan los colores?" label="Leyenda de colores de stock">
      <ul className="flex flex-col gap-2">
        {ROWS.map((row) => (
          <li key={row.state} className="flex items-start gap-2">
            <StockBadge
              state={row.state}
              units={row.units}
              label={STOCK_STATE_LABELS[row.state]}
              className="shrink-0"
            />
            <span>{row.rule}</span>
          </li>
        ))}
      </ul>
      <p>
        <span className="font-medium text-foreground">Corpac-Hco</span> por acabarse → pídelo a
        Almacén-Home desde la campanita. <span className="font-medium text-foreground">Almacén-Home</span> por acabarse →
        pídele al proveedor.
      </p>
      <LevelsNote showLink={showLevelsLink} />
    </InfoHint>
  );
}

// The (i) next to "Por acabarse (N)": what N counts, plus the colours.
export function LowCountHelp() {
  return (
    <InfoHint title="¿Qué es el número de “Por acabarse”?" label="Qué cuenta Por acabarse">
      <p>
        Es cuántos <span className="font-medium text-foreground">productos</span> tienen Almacén-Home o
        Corpac-Hco en el mínimo o menos. Un producto cuenta una sola vez, aunque esté bajo en los dos
        lugares.
      </p>
      <p>Tócalo para ver solo esos productos.</p>
      <ul className="flex flex-col gap-1.5">
        {ALERT_ROWS.map((row) => (
          <li key={row.state} className="flex items-start gap-2">
            <StockBadge state={row.state} units={row.units} label={STOCK_STATE_LABELS[row.state]} className="shrink-0" />
            <span>{row.rule}</span>
          </li>
        ))}
      </ul>
      <p>
        <span className="font-medium text-foreground">Corpac-Hco</span> baja → pídelo a Almacén-Home.{" "}
        <span className="font-medium text-foreground">Almacén-Home</span> bajo → pídele al proveedor.
      </p>
    </InfoHint>
  );
}
