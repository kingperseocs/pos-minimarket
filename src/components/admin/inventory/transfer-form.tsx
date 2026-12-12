"use client";

import { CheckIcon, PlusIcon, StoreIcon, CupSodaIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { transferStock } from "@/actions/inventory";
import { DraftControls, toastCleared } from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { PaperNote } from "@/components/ui/paper-note";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuantityStepper } from "@/components/scanner/quantity-stepper";
import { ScanHint, useScanFlash } from "@/components/scanner/scanner-status";
import { buildBarcodeIndex } from "@/domain/services/barcode-scan";
import type { CaptureSource } from "@/domain/value-objects/capture-source";
import { useFormDraft } from "@/hooks/use-form-draft";
import { useScanner } from "@/hooks/use-scanner";
import { displayLocationName } from "@/domain/services/location-display";
import { transferSentences } from "@/domain/services/packaging-description";
import { cn } from "@/lib/utils";
import type { LocationKind } from "@/domain/entities/inventory";
import { LOCATION_KIND_LABELS } from "@/domain/entities/inventory";

export type TransferProductOption = {
  id: number;
  name: string;
  // Units in the Almacén right now.
  available: number;
  // Units already at each point of sale, by location id.
  atPoint: Record<number, number>;
  barcode: string | null;
  presentations: {
    id: number;
    name: string;
    unitsTotal: number;
    barcode: string | null;
    // What it contains (null = units), to say "cada Caja trae 18 Paquetes".
    parentId?: number | null;
    qtyOfParent?: number;
  }[];
};

// A point of sale it can go to (the kiosk or a vending machine).
export type TransferDestination = {
  id: number;
  name: string;
  kind: LocationKind;
  address: string | null;
  cover: string | null;
};

const UNIT = "unit";

type Line = {
  key: string;
  productId: string;
  presentation: string;
  quantity: string;
  captureSource: CaptureSource;
};

const newLine = (): Line => ({
  key: crypto.randomUUID(),
  productId: "",
  presentation: UNIT,
  quantity: "",
  captureSource: "manual",
});

type FormState = { note: string; lines: Line[] };
const blankForm = (): FormState => ({ note: "", lines: [newLine()] });

// To the Tienda one usually carries the smallest pack (a Paquete, not the
// Caja): picked by default, Unidades still available.
function smallestPack(product: TransferProductOption | undefined) {
  const packs = product?.presentations ?? [];
  if (packs.length === 0) return UNIT;
  return String(packs.reduce((a, b) => (b.unitsTotal < a.unitsTotal ? b : a)).id);
}

// Almacén → a point of sale: the kiosk (then it sells at the till) or a
// vending machine.
export function TransferForm({
  products,
  destinations,
  initialDestinationId,
  doneHref,
}: {
  products: TransferProductOption[];
  destinations: TransferDestination[];
  // Preselected point (?a=id), else the kiosk.
  initialDestinationId?: number;
  // Where to go once saved (admin history or the warehouse home).
  doneHref: string;
}) {
  const router = useRouter();
  const [destinationId, setDestinationId] = useState<number | null>(
    () =>
      destinations.find((d) => d.id === initialDestinationId)?.id ??
      destinations.find((d) => d.kind === "store")?.id ??
      destinations[0]?.id ??
      null,
  );
  const destination = destinations.find((d) => d.id === destinationId) ?? null;
  // Shown with the store's own names (Corpac-Hco); a machine keeps its name.
  const toName = destination ? displayLocationName(destination.name) : "el punto de venta";
  const [isPending, startTransition] = useTransition();
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  // A transfer being prepared survives leaving the page or reloading it.
  const draft = useFormDraft<FormState>({
    key: "transfer:new",
    values: { note, lines },
    baseline: blankForm(),
    enabled: true,
    onRestore: applyForm,
  });

  function applyForm(next: FormState) {
    setNote(next.note ?? "");
    // Drop products no longer in the Almacén and presentations removed since.
    const restored = (next.lines ?? []).map((line) => {
      const product = products.find((p) => String(p.id) === line.productId);
      const keepsPresentation = product?.presentations.some(
        (pr) => String(pr.id) === line.presentation,
      );
      return {
        ...newLine(),
        ...line,
        productId: product ? line.productId : "",
        presentation: keepsPresentation ? line.presentation : UNIT,
      };
    });
    setLines(restored.length > 0 ? restored : [newLine()]);
  }

  function handleClear() {
    const before = { note, lines };
    applyForm(blankForm());
    draft.clear();
    setError(null);
    toastCleared(() => applyForm(before));
  }

  function update(key: string, patch: Partial<Line>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  const barcodes = useMemo(
    () =>
      buildBarcodeIndex({
        units: products.map((p) => ({ productId: p.id, barcode: p.barcode })),
        presentations: products.flatMap((p) =>
          p.presentations.map((pr) => ({ ...pr, productId: p.id })),
        ),
      }),
    [products],
  );
  const feedback = useScanFlash();
  const [scannedKey, setScannedKey] = useState<string | null>(null);

  // Each trigger on what goes to the shop floor adds 1 (box or unit).
  const { lastScanAt } = useScanner((code, source) => {
    const target = barcodes.get(code);
    if (!target) {
      feedback.fail();
      toast.error("Código no registrado", {
        id: "scan-unknown",
        description: `${code}. Elige el producto de la lista.`,
      });
      return;
    }
    const product = products.find((p) => p.id === target.productId);
    if (!product) {
      // Codes only cover what the Almacén holds: anything else isn't here.
      feedback.fail();
      toast.error("Ese producto no tiene stock en Almacén-Home", { id: "scan-unknown" });
      return;
    }
    const presentation =
      target.kind === "presentation" ? String(target.presentationId) : UNIT;
    const existing = lines.find(
      (l) => l.productId === String(product.id) && l.presentation === presentation,
    );
    const blank = lines.find((l) => l.productId === "");
    let key: string;
    if (existing) {
      key = existing.key;
      update(key, {
        quantity: String((Number(existing.quantity) || 0) + 1),
        captureSource: existing.captureSource === "scan" ? source : "manual",
      });
    } else {
      const line = {
        ...(blank ?? newLine()),
        productId: String(product.id),
        presentation,
        quantity: "1",
        captureSource: source,
      };
      key = line.key;
      setLines((prev) =>
        blank ? prev.map((l) => (l.key === blank.key ? line : l)) : [...prev, line],
      );
    }
    setScannedKey(key);
    feedback.ok();
    requestAnimationFrame(() =>
      document.getElementById(`line-${key}`)?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      if (!destination) {
        setError("Elige a dónde llevas los productos");
        return;
      }
      const result = await transferStock({
        toLocationId: destination.id,
        note,
        lines: lines.map((line) => ({
          productId: line.productId,
          presentationId: line.presentation === UNIT ? null : line.presentation,
          quantity: line.quantity,
          captureSource: line.captureSource,
        })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(
        destination.kind === "store"
          ? `Traslado #${result.data.id} listo: ya se puede vender en caja`
          : `Traslado #${result.data.id} listo: quedó registrado en ${displayLocationName(destination.name)}`,
      );
      draft.clear();
      router.push(doneHref);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <DestinationPicker
        destinations={destinations}
        value={destinationId}
        onChange={setDestinationId}
      />

      <div className="flex flex-col gap-3">
        <ScanHint lastScanAt={lastScanAt} flash={feedback.flash}>
          Dispara el lector sobre lo que llevas a {toName}.
        </ScanHint>
        {lines.map((line, index) => {
          const product = products.find((p) => String(p.id) === line.productId);
          const pack =
            line.presentation === UNIT
              ? null
              : (product?.presentations.find((p) => String(p.id) === line.presentation) ?? null);
          const unitsPer = pack?.unitsTotal ?? 1;
          const units = (Number(line.quantity) || 0) * unitsPer;
          // The pack the balances are told in (the chosen one, else the smallest).
          const sayIn =
            pack ??
            product?.presentations.find((p) => String(p.id) === smallestPack(product)) ??
            null;
          const tooMany = product !== undefined && units > product.available;
          return (
            <Card
              key={line.key}
              id={`line-${line.key}`}
              className={cn(line.key === scannedKey && "ring-2 ring-primary")}
            >
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-end gap-2">
                  <div className="flex flex-1 flex-col gap-2">
                    <Label htmlFor={`product-${line.key}`} required>Producto {index + 1}</Label>
                    <SearchableSelect
                      id={`product-${line.key}`}
                      value={line.productId || null}
                      onValueChange={(value) =>
                        value &&
                        update(line.key, {
                          productId: value,
                          presentation: smallestPack(products.find((p) => String(p.id) === value)),
                          captureSource: "manual",
                        })
                      }
                      placeholder="Elige el producto"
                      searchPlaceholder="Buscar por nombre o código…"
                      emptyText="Ningún producto coincide"
                      options={products.map((p) => ({
                        value: String(p.id),
                        label: `${p.name} (${p.available} en Almacén-Home)`,
                        // Searchable by its barcode too.
                        hint: p.barcode ?? undefined,
                      }))}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Quitar producto ${index + 1}`}
                    disabled={lines.length === 1}
                    onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  >
                    <XIcon />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`quantity-${line.key}`} required>
                      {pack ? `¿Cuántos ${pack.name}?` : "¿Cuántas unidades?"}
                    </Label>
                    <QuantityStepper
                      id={`quantity-${line.key}`}
                      min={1}
                      value={line.quantity}
                      onChange={(quantity) => update(line.key, { quantity })}
                      invalid={tooMany}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`presentation-${line.key}`}>En</Label>
                    <Select
                      value={line.presentation}
                      onValueChange={(value) =>
                        value && update(line.key, { presentation: value as string })
                      }
                      items={[
                        { value: UNIT, label: "Unidades" },
                        ...(product?.presentations ?? []).map((p) => ({
                          value: String(p.id),
                          label: `${p.name} (${p.unitsTotal} und)`,
                        })),
                      ]}
                    >
                      <SelectTrigger id={`presentation-${line.key}`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={UNIT}>Unidades</SelectItem>
                        {(product?.presentations ?? []).map((p) => (
                          <SelectItem key={p.id} value={String(p.id)}>
                            {p.name} ({p.unitsTotal} und)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                {product && units > 0 && (
                  <TransferSummary
                    {...transferSentences({
                      quantity: Number(line.quantity) || 0,
                      pack,
                      packs: product.presentations,
                      sayIn,
                      available: product.available,
                      inStore: destination ? (product.atPoint[destination.id] ?? 0) : 0,
                      destination: toName,
                    })}
                  />
                )}
              </CardContent>
            </Card>
          );
        })}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={() => setLines((prev) => [...prev, newLine()])}
        >
          <PlusIcon data-icon="inline-start" />
          Agregar producto
        </Button>
      </div>

      <PaperNote
        id="transfer-note"
        placeholder="Ej. Reposición del turno tarde"
        value={note}
        onChange={setNote}
      />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-4 border-t pt-4">
        <DraftControls
          onClear={handleClear}
          clearDisabled={isPending}
          draftStatus={draft.status}
          className="mr-auto"
        />
        <Button type="submit" size="lg" disabled={isPending || !destination}>
          {isPending ? "Trasladando..." : `Trasladar a ${destination ? displayLocationName(destination.name) : "un punto"}`}
        </Button>
      </div>
    </form>
  );
}

// "¿A dónde lo llevas?": one card per active point of sale, cover photo,
// name and type. Radio semantics so the keyboard and screen readers work.
function DestinationPicker({
  destinations,
  value,
  onChange,
}: {
  destinations: TransferDestination[];
  value: number | null;
  onChange: (id: number) => void;
}) {
  if (destinations.length === 0) {
    return (
      <p role="alert" className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
        No hay puntos de venta activos. El administrador los crea en Ubicaciones.
      </p>
    );
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">¿A dónde lo llevas?</legend>
      <div role="radiogroup" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {destinations.map((d) => {
          const selected = d.id === value;
          const Icon = d.kind === "vending" ? CupSodaIcon : StoreIcon;
          return (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(d.id)}
              className={cn(
                "group relative flex flex-col overflow-hidden rounded-xl border bg-card text-left transition-all",
                "outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                selected ? "border-primary ring-2 ring-primary" : "hover:-translate-y-0.5 hover:shadow-md",
              )}
            >
              <div className="relative aspect-[16/9] w-full bg-muted">
                {d.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={d.cover} alt="" className="size-full object-cover" loading="lazy" />
                ) : (
                  <div className="flex size-full items-center justify-center text-muted-foreground">
                    <Icon className="size-8" />
                  </div>
                )}
                {selected && (
                  <span className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <CheckIcon className="size-4" />
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-0.5 p-3">
                <span className="truncate text-sm font-semibold">{displayLocationName(d.name)}</span>
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Icon className="size-3.5" />
                  {LOCATION_KIND_LABELS[d.kind]}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

// What the transfer does, in plain sentences: what you take, what stays in
// the Almacén and how the Tienda ends up.
function TransferSummary({
  carry,
  warehouse,
  store,
  tooMany,
}: {
  carry: string;
  warehouse: string;
  store: string;
  tooMany: boolean;
}) {
  return (
    <ul className="flex flex-col gap-1.5 rounded-lg border bg-muted/30 p-3 text-sm">
      <li className="font-medium">{carry}</li>
      <li className={cn("text-muted-foreground", tooMany && "font-medium text-destructive")}>{warehouse}</li>
      <li className="text-muted-foreground">{store}</li>
    </ul>
  );
}
