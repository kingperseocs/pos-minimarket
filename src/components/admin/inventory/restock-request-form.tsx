"use client";

import { ClipboardListIcon, PackageCheckIcon, PackagePlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTransferRequest } from "@/actions/inventory";
import { DraftControls, toastCleared } from "@/components/admin/form-dialog";
import { StockBadge, STOCK_TONE } from "@/components/stock-state";
import { QuantityStepper } from "@/components/scanner/quantity-stepper";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import type { TransferRequestPriority } from "@/domain/entities/receiving";
import { displayLocationName } from "@/domain/services/location-display";
import { stockState, type StockState } from "@/domain/services/stock-alert";
import {
  requestLineText,
  suggestPresentation,
  type RestockItem,
} from "@/domain/services/transfer-request";
import { useFormDraft } from "@/hooks/use-form-draft";
import { cn } from "@/lib/utils";
import { PriorityPicker } from "./priority-picker";
import { blockText } from "./quick-restock";
import {
  DestinationPicker,
  type TransferDestination,
  type TransferProductOption,
} from "./transfer-form";
import { safeAction } from "@/lib/safe-action";

const UNIT = "unit";

type Row = {
  key: string;
  productId: string;
  presentation: string;
  quantity: string;
  // Ticked = goes in the request.
  on: boolean;
  // Came from "por acabarse" (ticked off, not removed); else added by hand.
  suggested: boolean;
};

type FormState = { note: string; priority: TransferRequestPriority; rows: Row[] };

// "Pedir a Almacén-Home": what is running out at the point of sale comes
// listed and ticked, each with a suggested quantity in the pack the Almacén
// moves. The admin only adjusts how many and in what, and sends it.
export function RestockRequestForm({
  products,
  destinations,
  destinationId,
  items,
  afterSubmitHref = "/admin/inventory/traslados",
  destinationHref = (id) => `/admin/inventory/traslados/pedido?a=${id}`,
  canReceiveGoods = true,
}: {
  // Where to go once sent, and the page of another point (null = the point
  // is fixed, as for the cashier, who asks for the kiosk only).
  afterSubmitHref?: string;
  destinationHref?: ((id: number) => string) | null;
  // The admin can buy from the supplier what the Almacén lacks; the cashier
  // tells the admin.
  canReceiveGoods?: boolean;
  // What the Almacén holds (only that can be asked for).
  products: TransferProductOption[];
  destinations: TransferDestination[];
  destinationId: number | null;
  // What is running out at that point, with what blocks it if anything.
  items: RestockItem[];
}) {
  const router = useRouter();
  const destination = destinations.find((d) => d.id === destinationId) ?? null;
  const toName = destination ? displayLocationName(destination.name) : "el punto de venta";
  const productOf = (id: string) => products.find((p) => String(p.id) === id);
  const askable = items.filter((item) => item.blocked === null);
  // Also running out, but the Almacén can't send it now (none there, already
  // asked for or on its way): listed too, so nothing has to be looked up.
  const blocked = items.filter((item) => item.blocked !== null);
  const itemOf = new Map(items.map((item) => [String(item.productId), item]));

  const initialForm = (): FormState => ({
    note: "",
    // Something sold out: high by default; otherwise medium.
    priority: askable.some((item) => item.state === "out") ? "high" : "medium",
    rows: askable.flatMap((item) => {
      const product = productOf(String(item.productId));
      if (!product) return [];
      const pick = suggestPresentation(item.suggested, item.available, product.presentations);
      return [
        {
          key: `s-${item.productId}`,
          productId: String(item.productId),
          presentation: pick.presentationId === null ? UNIT : String(pick.presentationId),
          quantity: String(pick.quantity),
          on: true,
          suggested: true,
        },
      ];
    }),
  });

  const [form, setForm] = useState<FormState>(initialForm);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();

  const draft = useFormDraft<FormState>({
    key: `transfer-request:${destinationId ?? "none"}`,
    values: form,
    baseline: initialForm(),
    enabled: destination !== null,
    onRestore: (saved) => setForm(sanitize(saved)),
  });

  // A restored draft drops products the Almacén no longer holds and packs
  // removed since.
  function sanitize(saved: FormState): FormState {
    const base = initialForm();
    const rows = (saved.rows ?? []).filter((row) => productOf(row.productId)).map((row) => {
      const keepsPack = productOf(row.productId)?.presentations.some((p) => String(p.id) === row.presentation);
      return { ...row, presentation: keepsPack ? row.presentation : UNIT };
    });
    return { note: saved.note ?? "", priority: saved.priority ?? base.priority, rows };
  }

  function updateRow(key: string, patch: Partial<Row>) {
    setForm((prev) => ({
      ...prev,
      rows: prev.rows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
  }

  function addProduct(productId: string | null) {
    if (!productId) return;
    const existing = form.rows.find((row) => row.productId === productId);
    if (existing) {
      updateRow(existing.key, { on: true });
      focusRow(existing.key);
      return;
    }
    const key = crypto.randomUUID();
    setForm((prev) => ({
      ...prev,
      rows: [
        ...prev.rows,
        { key, productId, presentation: UNIT, quantity: "1", on: true, suggested: false },
      ],
    }));
    focusRow(key);
  }

  function focusRow(key: string) {
    requestAnimationFrame(() =>
      document.getElementById(`row-${key}`)?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
  }

  function handleClear() {
    const before = form;
    setForm(initialForm());
    draft.clear();
    setError(null);
    toastCleared(() => setForm(before));
  }

  // Each row in units, and what each product adds up to against the Almacén.
  const unitsOf = (row: Row) => {
    const pack = productOf(row.productId)?.presentations.find((p) => String(p.id) === row.presentation);
    return (Number(row.quantity) || 0) * (pack?.unitsTotal ?? 1);
  };
  const chosen = form.rows.filter((row) => row.on);
  const askedOf = new Map<string, number>();
  for (const row of chosen) askedOf.set(row.productId, (askedOf.get(row.productId) ?? 0) + unitsOf(row));
  const overflows = (productId: string) => (askedOf.get(productId) ?? 0) > (productOf(productId)?.available ?? 0);
  const invalid = chosen.some(
    (row) => !Number.isInteger(Number(row.quantity)) || Number(row.quantity) < 1 || overflows(row.productId),
  );
  const summary = chosen.map((row) => {
    const product = productOf(row.productId);
    const pack = product?.presentations.find((p) => String(p.id) === row.presentation) ?? null;
    return {
      key: row.key,
      name: product?.name ?? "",
      text: requestLineText({
        units: unitsOf(row),
        presentationName: pack?.name ?? null,
        quantity: pack ? Number(row.quantity) : null,
      }),
    };
  });

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!destination) return setError("Elige para qué punto de venta es el pedido");
    if (chosen.length === 0) return setError("Marca al menos un producto");
    if (invalid) return setError("Revisa las cantidades marcadas en rojo");
    setConfirming(true);
  }

  function send() {
    setConfirming(false);
    if (!destination) return;
    startTransition(async () => {
      const result = await safeAction(() => createTransferRequest({
        toLocationId: destination.id,
        priority: form.priority,
        note: form.note,
        lines: chosen.map((row) => ({
          productId: row.productId,
          presentationId: row.presentation === UNIT ? null : row.presentation,
          quantity: row.quantity,
        })),
      }));
      if (!result.ok) {
        setError(result.error);
        // The footer button may be far from the error text: say it there too.
        toast.error(result.error, { id: "save-failed" });
        return;
      }
      toast.success(`Pedido #${result.data.id} enviado a Almacén-Home`, {
        description: "El almacenero ya lo ve en Trasladar y llegó el aviso a Telegram.",
      });
      draft.clear();
      router.push(afterSubmitHref);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {destinationHref && destinations.length > 1 && (
        <DestinationPicker
          destinations={destinations}
          value={destinationId}
          onChange={(id) => router.replace(destinationHref(id))}
        />
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">
            {items.length > 0 ? `Le falta a ${toName} (${items.length})` : `Nada por reponer en ${toName}`}
          </h2>
          {items.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {askable.length > 0
                ? "Ya viene la cantidad sugerida: ajústala o desmarca lo que no quieras."
                : "Nada de esto se puede enviar todavía: mira el motivo en cada producto."}
            </p>
          )}
        </div>

        {form.rows.length === 0 && blocked.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            <PackageCheckIcon className="size-8" aria-hidden />
            <p>Todo lo de {toName} está sobre su mínimo. Si igual necesitas algo, agrégalo abajo.</p>
          </div>
        ) : (
          <Card className="py-0">
            <CardContent className="divide-y px-0">
              {form.rows.map((row) => (
                <RequestRow
                  key={row.key}
                  row={row}
                  product={productOf(row.productId)}
                  item={itemOf.get(row.productId)}
                  destinationId={destinationId}
                  toName={toName}
                  units={unitsOf(row)}
                  overflow={row.on && overflows(row.productId)}
                  disabled={isPending}
                  onChange={(patch) => updateRow(row.key, patch)}
                  onRemove={() =>
                    setForm((prev) => ({ ...prev, rows: prev.rows.filter((r) => r.key !== row.key) }))
                  }
                />
              ))}
              {blocked
                // A product added by hand already has its own row.
                .filter((item) => !form.rows.some((row) => row.productId === String(item.productId)))
                .map((item) => (
                  <BlockedRow key={item.productId} item={item} toName={toName} canReceiveGoods={canReceiveGoods} />
                ))}
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-2 sm:max-w-md">
          <Label htmlFor="request-add-product">Agregar otro producto</Label>
          <SearchableSelect
            id="request-add-product"
            value={null}
            onValueChange={addProduct}
            placeholder="Buscar en Almacén-Home…"
            searchPlaceholder="Buscar por nombre o código…"
            emptyText="Ningún producto coincide"
            options={products.map((p) => ({
              value: String(p.id),
              label: `${p.name} (${p.available} en Almacén-Home)`,
              hint: p.barcode ?? undefined,
            }))}
          />
        </div>
      </section>

      <div className="flex flex-col gap-2">
        <Label>Prioridad</Label>
        <PriorityPicker
          value={form.priority}
          onChange={(priority) => setForm((prev) => ({ ...prev, priority }))}
        />
      </div>

      <PaperNote
        id="request-note"
        placeholder="Ej. Para el fin de semana largo"
        value={form.note}
        onChange={(note) => setForm((prev) => ({ ...prev, note }))}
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
        <Button type="submit" size="lg" disabled={isPending || !destination || chosen.length === 0}>
          <ClipboardListIcon data-icon="inline-start" />
          {isPending
            ? "Enviando..."
            : chosen.length === 0
              ? "Marca qué pedir"
              : `Enviar pedido (${chosen.length})`}
        </Button>
      </div>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Enviar el pedido a Almacén-Home?</AlertDialogTitle>
            <AlertDialogDescription>
              {summary.length} {summary.length === 1 ? "producto" : "productos"} para {toName}. El
              almacenero lo verá en Trasladar y le llegará el aviso a Telegram.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="max-h-60 overflow-y-auto rounded-lg border text-sm">
            {summary.map((line) => (
              <li key={line.key} className="flex justify-between gap-3 border-b px-3 py-1.5 last:border-0">
                <span className="min-w-0 wrap-break-word">{line.name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{line.text}</span>
              </li>
            ))}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel>No, volver a revisar</AlertDialogCancel>
            <AlertDialogAction onClick={send}>Sí, enviar pedido</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

// One product of the request: tick, name and stock at both places, how many
// and in what (Unidades / Paquete / Caja), and what that is in units.
function RequestRow({
  row,
  product,
  item,
  destinationId,
  toName,
  units,
  overflow,
  disabled,
  onChange,
  onRemove,
}: {
  row: Row;
  product: TransferProductOption | undefined;
  item: RestockItem | undefined;
  destinationId: number | null;
  toName: string;
  units: number;
  overflow: boolean;
  disabled: boolean;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  if (!product) return null;
  const atPoint = item?.units ?? (destinationId === null ? 0 : (product.atPoint[destinationId] ?? 0));
  const minStock = item?.minStock ?? product.minStock ?? 0;
  const state: StockState = item?.state ?? stockState(atPoint, minStock);
  const id = `row-${row.key}`;
  return (
    <div
      id={id}
      className={cn(
        "flex flex-col gap-3 px-4 py-3 transition-opacity lg:flex-row lg:items-center",
        row.on ? STOCK_TONE[state].cell : "opacity-60",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {row.suggested ? (
          <input
            id={`${id}-on`}
            type="checkbox"
            className="mt-1 size-4 shrink-0 accent-primary"
            checked={row.on}
            disabled={disabled}
            onChange={(e) => onChange({ on: e.target.checked })}
            aria-label={`Pedir ${product.name}`}
          />
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-6 shrink-0 rounded-md bg-rose-100 text-rose-700 hover:bg-rose-200 hover:text-rose-800 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
            aria-label={`Quitar ${product.name}`}
            disabled={disabled}
            onClick={onRemove}
          >
            <XIcon />
          </Button>
        )}
        <label htmlFor={row.suggested ? `${id}-on` : undefined} className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{product.name}</span>
            <StockBadge state={state} units={Math.max(atPoint, 0)} />
          </span>
          <span className="block text-xs text-muted-foreground">
            {toName}: {atPoint}
            {minStock > 0 ? ` · mín. ${minStock}` : ""} · Almacén-Home: {product.available}
          </span>
        </label>
      </div>

      {row.on && (
        <div className="flex flex-wrap items-center gap-2 pl-7 lg:flex-nowrap lg:pl-0">
          <QuantityStepper
            id={`${id}-quantity`}
            min={1}
            value={row.quantity}
            onChange={(quantity) => onChange({ quantity })}
            invalid={overflow}
            className="w-40"
          />
          <Select
            value={row.presentation}
            onValueChange={(value) => value && onChange({ presentation: value as string })}
            items={[
              { value: UNIT, label: "Unidades" },
              ...product.presentations.map((p) => ({
                value: String(p.id),
                label: `${p.name} (${p.unitsTotal} und)`,
              })),
            ]}
          >
            <SelectTrigger aria-label={`En qué pides ${product.name}`} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNIT}>Unidades</SelectItem>
              {product.presentations.map((p) => (
                <SelectItem key={p.id} value={String(p.id)}>
                  {p.name} ({p.unitsTotal} und)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span
            className={cn(
              "w-28 text-right text-sm tabular-nums",
              overflow ? "font-medium text-destructive" : "text-muted-foreground",
            )}
          >
            {overflow ? `Solo hay ${product.available}` : `= ${units} und`}
          </span>
        </div>
      )}
    </div>
  );
}

// Running out at the point of sale but not askable now: shown with why, and
// what to do when the Almacén has none (buy it from the supplier).
function BlockedRow({
  item,
  toName,
  canReceiveGoods,
}: {
  item: RestockItem;
  toName: string;
  canReceiveGoods: boolean;
}) {
  return (
    <div className="flex flex-col gap-2 bg-muted/40 px-4 py-3 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="mt-1 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{item.productName}</span>
            <StockBadge state={item.state} units={Math.max(item.units, 0)} />
          </span>
          <span className="block text-xs text-muted-foreground">
            {toName}: {item.units}
            {item.minStock > 0 ? ` · mín. ${item.minStock}` : ""} · Almacén-Home: {item.available}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 pl-7 lg:pl-0">
        <span
          className={cn(
            "text-sm",
            item.blocked?.kind === "no_stock" ? "font-medium text-destructive" : "text-muted-foreground",
          )}
        >
          {blockText(item)}
        </span>
        {item.blocked?.kind === "no_stock" && !canReceiveGoods && (
          <span className="text-xs text-muted-foreground">Avísale al administrador.</span>
        )}
        {item.blocked?.kind === "no_stock" && canReceiveGoods && (
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link href="/admin/inventory/ingresos/nuevo" />}
          >
            <PackagePlusIcon data-icon="inline-start" />
            Ingresar mercadería
          </Button>
        )}
      </div>
    </div>
  );
}
