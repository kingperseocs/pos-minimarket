"use client";

import { CheckCircle2Icon, ChevronDownIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { submitDailyCount } from "@/actions/inventory";
import {
  type LotLine,
  LotLinesField,
  lotLinesTotal,
  newLotLine,
} from "@/components/admin/inventory/lot-lines-field";
import { DraftControls, toastCleared } from "@/components/admin/form-dialog";
import { EmptyState } from "@/components/empty-state";
import { QuantityStepper } from "@/components/scanner/quantity-stepper";
import { ScanHint, useScanFlash } from "@/components/scanner/scanner-status";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { DailyCountProduct } from "@/domain/entities/daily-count";
import { COUNT_REASON_LABELS } from "@/domain/services/daily-count";
import type { CaptureSource } from "@/domain/value-objects/capture-source";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useScanner } from "@/hooks/use-scanner";
import { cn } from "@/lib/utils";
import { safeAction } from "@/lib/safe-action";

// none: "No hay ninguno" for products counted by expiry date.
// source: null until touched; "scan" while only the reader added to it.
type Entry = {
  counted: string;
  lots: LotLine[];
  none: boolean;
  source: CaptureSource | null;
};

// A unit's or a box's code: a box adds all its units at once.
export type CountCode = { barcode: string; productId: number; units: number };

type DraftState = { entries: Record<number, Entry>; added: number[] };

const blankEntry = (p: DailyCountProduct): Entry => ({
  counted: "",
  none: false,
  source: null,
  // Known dates are suggested; quantities are not.
  lots: p.lotDates.length ? p.lotDates.map((d) => newLotLine(d)) : [newLotLine()],
});

const isDone = (p: DailyCountProduct, entry: Entry | undefined) =>
  !!entry && (p.tracksExpiry ? entry.none || lotLinesTotal(entry.lots) > 0 : entry.counted !== "");

const countedUnits = (p: DailyCountProduct, entry: Entry) =>
  p.tracksExpiry ? (entry.none ? 0 : lotLinesTotal(entry.lots)) : Number(entry.counted) || 0;

// The day's CheckList at one location, built for a phone: a select with a
// search to jump to any product (today's, or another one to add), one
// short row per product that unfolds to count it, and the save button
// always at hand. Whoever counts never sees the system's number.
export function DailyCountForm({
  locationId,
  locationName,
  products,
  others,
  codes,
}: {
  locationId: number;
  locationName: string;
  // Suggested by the system today (they must all be counted).
  products: DailyCountProduct[];
  // The rest at this location, to add by hand.
  others: DailyCountProduct[];
  codes: CountCode[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const blankEntries = (list: DailyCountProduct[]): Record<number, Entry> =>
    Object.fromEntries(list.map((p) => [p.productId, blankEntry(p)]));
  const [entries, setEntries] = useState<Record<number, Entry>>(() => blankEntries(products));

  const addedProducts = added
    .map((id) => others.find((p) => p.productId === id))
    .filter((p): p is DailyCountProduct => p !== undefined)
    .map((p) => ({ ...p, reasons: ["added" as const] }));
  const list = [...products, ...addedProducts];

  // A CheckList half-done survives leaving the page or reloading it — for
  // today only: tomorrow's starts fresh.
  const draft = useFormDraft<DraftState>({
    key: `daily-count:v2:${locationId}:${storeDateKey(new Date())}`,
    values: { entries, added },
    baseline: { entries: blankEntries(products), added: [] },
    enabled: products.length + others.length > 0,
    onRestore: applyDraft,
  });

  function applyDraft(next: DraftState) {
    const keep = (next.added ?? []).filter((id) => others.some((p) => p.productId === id));
    const all = [...products, ...others.filter((p) => keep.includes(p.productId))];
    const blank = blankEntries(all);
    setAdded(keep);
    setEntries(
      Object.fromEntries(
        all.map((p) => {
          const saved = next.entries?.[p.productId];
          return [p.productId, saved ? { ...blank[p.productId], ...saved } : blank[p.productId]];
        }),
      ),
    );
  }

  function handleClear() {
    const before = { entries, added };
    applyDraft({ entries: blankEntries(products), added: [] });
    setOpenId(null);
    draft.clear();
    setError(null);
    toastCleared(() => applyDraft(before), "CheckList limpiado");
  }

  function update(productId: number, patch: Partial<Entry>) {
    setEntries((prev) => ({ ...prev, [productId]: { ...prev[productId], ...patch } }));
  }

  // Opens a product's row (adding it when it isn't on today's list) and
  // brings it into view.
  function openProduct(productId: number) {
    if (!list.some((p) => p.productId === productId)) {
      const extra = others.find((p) => p.productId === productId);
      if (!extra) return;
      setAdded((prev) => [...prev, productId]);
      setEntries((prev) => ({ ...prev, [productId]: prev[productId] ?? blankEntry(extra) }));
      toast.success(`${extra.productName} agregado al CheckList`);
    }
    setOpenId(productId);
    requestAnimationFrame(() =>
      document
        .getElementById(`count-row-${productId}`)
        ?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  }

  const feedback = useScanFlash();
  function handleCode(code: string, source: CaptureSource) {
    const match = codes.find((c) => c.barcode === code);
    const product =
      match &&
      (list.find((p) => p.productId === match.productId) ??
        others.find((p) => p.productId === match.productId));
    if (!match || !product) {
      feedback.fail();
      toast.error("Ese producto no está en esta ubicación", {
        id: "scan-unknown",
        description: `Código ${code}.`,
      });
      return;
    }
    openProduct(product.productId);
    const entry = entries[product.productId] ?? blankEntry(product);
    const nextSource: CaptureSource =
      entry.source === null || entry.source === "scan" ? source : "manual";
    if (!product.tracksExpiry) {
      setEntries((prev) => ({
        ...prev,
        [product.productId]: {
          ...entry,
          counted: String((Number(entry.counted) || 0) + match.units),
          source: nextSource,
        },
      }));
      feedback.ok();
      return;
    }
    // By expiry date: the code carries no date, so a scan only adds up when
    // there is a single date line to add to.
    if (entry.lots.length === 1 && !entry.none) {
      const [lot] = entry.lots;
      setEntries((prev) => ({
        ...prev,
        [product.productId]: {
          ...entry,
          lots: [{ ...lot, quantity: String((Number(lot.quantity) || 0) + match.units) }],
          source: nextSource,
        },
      }));
      feedback.ok();
      return;
    }
    feedback.fail();
    toast.info(`${product.productName} se cuenta por fecha`, {
      id: "scan-lots",
      description: "Escribe cuántos hay en cada fecha de vencimiento.",
    });
  }
  // A computer's keyboard: a code typed + Enter with nothing focused.
  useScanner(handleCode);

  if (products.length === 0 && others.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2Icon}
        title={`Nada que contar en ${locationName}`}
        description="Aún no hay mercadería aquí. Vuelve cuando llegue."
      />
    );
  }

  const done = products.filter((p) => isDone(p, entries[p.productId])).length;
  const total = products.length;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    // Today's suggestions must all be counted; added ones only if touched.
    const missing = products.filter((p) => !isDone(p, entries[p.productId]));
    if (missing.length > 0) {
      setError(
        `Falta contar: ${missing.map((p) => p.productName).join(", ")}. Si no hay ninguno, pon 0 o marca «No hay ninguno».`,
      );
      openProduct(missing[0].productId);
      return;
    }
    const toSend = list.filter((p) => isDone(p, entries[p.productId]));
    if (toSend.length === 0) {
      setError("Cuenta al menos un producto.");
      return;
    }
    startTransition(async () => {
      const result = await safeAction(() => submitDailyCount({
        locationId,
        items: toSend.map((p) => {
          const entry = entries[p.productId];
          const captureSource = entry.source ?? "manual";
          if (!p.tracksExpiry) {
            return { productId: p.productId, counted: entry.counted, captureSource };
          }
          if (entry.none) {
            return { productId: p.productId, counted: 0, lots: [], captureSource: "manual" };
          }
          return {
            productId: p.productId,
            counted: lotLinesTotal(entry.lots),
            lots: entry.lots.map(({ expiresAt, quantity }) => ({ expiresAt, quantity })),
            captureSource,
          };
        }),
      }));
      if (!result.ok) {
        setError(result.error);
        // The footer button may be far from the error text: say it there too.
        toast.error(result.error, { id: "save-failed" });
        return;
      }
      const { matched, pending } = result.data;
      draft.clear();
      setAdded([]);
      setOpenId(null);
      toast.success("CheckList guardado. ¡Gracias!", {
        description:
          pending === 0
            ? `Los ${matched} productos coinciden con el sistema.`
            : `${matched} coinciden · ${pending} ${pending === 1 ? "pasa" : "pasan"} al administrador para revisar.`,
      });
      router.refresh();
    });
  }

  const listed = new Set(list.map((p) => p.productId));
  const options = [
    ...list.map((p) => ({
      value: String(p.productId),
      label: p.productName,
      hint: isDone(p, entries[p.productId])
        ? `✓ Contado · ${p.categoryName}`
        : `${p.reasons.includes("added") ? "Agregado" : "De hoy"} · ${p.categoryName}`,
    })),
    ...others
      .filter((p) => !listed.has(p.productId))
      .map((p) => ({
        value: String(p.productId),
        label: p.productName,
        hint: `+ Agregar al CheckList · ${p.categoryName}`,
      })),
  ];

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="checklist-search">Buscar producto</Label>
        <SearchableSelect
          id="checklist-search"
          label="Buscar producto"
          value={openId === null ? null : String(openId)}
          onValueChange={(value) => value && openProduct(Number(value))}
          placeholder="Elige o busca un producto…"
          searchPlaceholder="Nombre o código…"
          searchThreshold={0}
          options={options}
          triggerClassName="h-11"
        />
        <ScanHint flash={feedback.flash} onScan={(code) => handleCode(code, "scan")}>
          O escanea el código: abre el producto y suma solo.
        </ScanHint>
      </div>

      {total > 0 && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {done} de {total} contados
            </span>
            <span className="text-xs text-muted-foreground">en {locationName}</span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-label="Avance del CheckList"
          >
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          Hoy no hay sugerencias en {locationName}. Si notas algo raro, búscalo arriba y cuéntalo.
        </p>
      ) : (
        <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
          {list.map((p, index) => {
            const entry = entries[p.productId] ?? blankEntry(p);
            const open = openId === p.productId;
            const counted = isDone(p, entry);
            return (
              <li key={p.productId} id={`count-row-${p.productId}`} className="scroll-mt-4">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : p.productId)}
                  className={cn(
                    "flex w-full items-start gap-3 px-3 py-3 text-left transition-colors",
                    open ? "bg-muted/60" : "hover:bg-muted/40",
                    counted && !open && "bg-emerald-500/5",
                  )}
                >
                  <span className="mt-0.5 rounded-md bg-foreground/90 px-1.5 py-0.5 font-mono text-xs font-semibold text-background tabular-nums">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block font-semibold break-words">{p.productName}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {[p.categoryName, ...p.reasons.map((r) => COUNT_REASON_LABELS[r])].join(" · ")}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
                      counted
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {counted
                      ? p.tracksExpiry && entry.none
                        ? "Ninguno"
                        : `✓ ${countedUnits(p, entry)} ${countedUnits(p, entry) === 1 ? "und" : "unds"}`
                      : "Pendiente"}
                  </span>
                  <ChevronDownIcon
                    aria-hidden
                    className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
                  />
                </button>
                {open && (
                  <div className="flex flex-col gap-3 border-t bg-background px-3 py-3">
                    {p.tracksExpiry ? (
                      <>
                        <label
                          className={cn(
                            "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 text-sm font-medium transition-colors",
                            entry.none
                              ? "border-primary bg-primary/10 text-primary"
                              : "text-muted-foreground hover:bg-muted",
                          )}
                        >
                          <input
                            type="checkbox"
                            className="size-5 accent-primary"
                            checked={entry.none}
                            onChange={(e) => update(p.productId, { none: e.target.checked })}
                          />
                          No hay ninguno en {locationName}
                        </label>
                        {!entry.none && (
                          <LotLinesField
                            lines={entry.lots}
                            onChange={(lots) => update(p.productId, { lots, source: "manual" })}
                          />
                        )}
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-3">
                        <Label htmlFor={`count-${p.productId}`}>Contaste</Label>
                        <QuantityStepper
                          id={`count-${p.productId}`}
                          value={entry.counted}
                          onChange={(value) => update(p.productId, { counted: value, source: "manual" })}
                          className="w-44"
                        />
                        <span className="text-sm text-muted-foreground">unds · si no hay, pon 0</span>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Always at hand: no scrolling to the end to save. */}
      <div className="sticky bottom-(--tab-bar-h) z-10 -mx-4 flex items-center justify-between gap-3 border-t bg-background/95 px-4 py-3 backdrop-blur">
        <DraftControls onClear={handleClear} clearDisabled={isPending} draftStatus={draft.status} />
        <Button type="submit" size="lg" disabled={isPending}>
          {isPending ? "Guardando..." : total > 0 ? `Guardar CheckList (${done}/${total})` : "Guardar CheckList"}
        </Button>
      </div>
    </form>
  );
}
