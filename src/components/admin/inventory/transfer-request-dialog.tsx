"use client";

import { ClipboardListIcon, PlusIcon, SparklesIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createTransferRequest } from "@/actions/inventory";
import {
  FORM_DIALOG_CONTENT,
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
} from "@/components/admin/form-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { displayLocationName } from "@/domain/services/location-display";
import { suggestTransferUnits } from "@/domain/services/transfer-request";
import { cn } from "@/lib/utils";
import type { TransferRequestPriority } from "@/domain/entities/receiving";
import { PriorityPicker } from "./priority-picker";
import type { TransferDestination, TransferProductOption } from "./transfer-form";

type Line = { key: string; productId: string; units: string };
const newLine = (productId = "", units = ""): Line => ({
  key: crypto.randomUUID(),
  productId,
  units,
});

// "Pedir traslado": the admin asks Almacén-Home for what a point of sale
// needs, in a dialog. With a single point of sale (Corpac-Hco) there is
// nothing to choose; the warehouse keeper sees the request and Telegram
// hears it.
export function TransferRequestDialog({
  products,
  destinations,
  defaultOpen = false,
}: {
  products: TransferProductOption[];
  destinations: TransferDestination[];
  // Opened on arrival (?pedir=1, from the bell).
  defaultOpen?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [isPending, startTransition] = useTransition();
  const firstId = destinations.find((d) => d.kind === "store")?.id ?? destinations[0]?.id ?? null;
  const [destinationId, setDestinationId] = useState<number | null>(firstId);
  const destination = destinations.find((d) => d.id === destinationId) ?? null;
  const toName = destination ? displayLocationName(destination.name) : "el punto de venta";
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [note, setNote] = useState("");
  const [priority, setPriority] = useState<TransferRequestPriority>("medium");
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setDestinationId(firstId);
    setLines([newLine()]);
    setNote("");
    setPriority("medium");
    setError(null);
  }

  function update(key: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  // What is at or under its minimum at this point, enough to reach twice it.
  function suggest() {
    if (!destination) return;
    const chosen = new Set(lines.map((l) => l.productId).filter(Boolean));
    const suggested = products
      .filter((p) => !chosen.has(String(p.id)))
      .map((p) => ({
        id: p.id,
        units: suggestTransferUnits(p.atPoint[destination.id] ?? 0, p.minStock ?? 0, p.available),
      }))
      .filter((s) => s.units > 0)
      .map((s) => newLine(String(s.id), String(s.units)));
    if (suggested.length === 0) {
      toast.info(`Nada se está acabando en ${toName}`, {
        description: "O no hay stock en Almacén-Home para reponerlo.",
      });
      return;
    }
    setLines((prev) => [...prev.filter((l) => l.productId !== ""), ...suggested]);
  }

  function send() {
    setError(null);
    if (!destination) return setError("Elige para qué punto de venta es el pedido");
    const filled = lines.filter((l) => l.productId !== "");
    if (filled.length === 0) return setError("Agrega al menos un producto");
    startTransition(async () => {
      const result = await createTransferRequest({
        toLocationId: destination.id,
        priority,
        note,
        lines: filled.map((l) => ({ productId: l.productId, units: l.units })),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(`Pedido #${result.data.id} enviado a Almacén-Home`, {
        description: "El almacenero ya lo ve en Trasladar y llegó el aviso a Telegram.",
      });
      setOpen(false);
      reset();
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <ClipboardListIcon data-icon="inline-start" />
            Pedir traslado
          </Button>
        }
      />
      <DialogContent className={cn(FORM_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <FormDialogHeader
          icon={ClipboardListIcon}
          title={destinations.length <= 1 ? `Pedir traslado · Para ${toName}` : "Pedir traslado"}
          description="Almacén-Home lo prepara y lo despacha; la caja confirma lo que llegó. Pide en unidades."
        />
        <FormDialogBody className="gap-3">
          {destinations.length > 1 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="request-destination">Para</Label>
              <Select
                value={destinationId === null ? null : String(destinationId)}
                onValueChange={(value) => value && setDestinationId(Number(value))}
                items={destinations.map((d) => ({ value: String(d.id), label: displayLocationName(d.name) }))}
              >
                <SelectTrigger id="request-destination" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {destinations.map((d) => (
                    <SelectItem key={d.id} value={String(d.id)}>
                      {displayLocationName(d.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label>Prioridad</Label>
            <PriorityPicker value={priority} onChange={setPriority} />
          </div>

          <ul className="flex flex-col gap-2">
            {lines.map((line, index) => {
              const product = products.find((p) => String(p.id) === line.productId);
              const atPoint = product && destination ? (product.atPoint[destination.id] ?? 0) : null;
              return (
                <li key={line.key} className="flex flex-col gap-1 rounded-lg border p-2">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <SearchableSelect
                        id={`request-product-${line.key}`}
                        label={`Producto ${index + 1}`}
                        value={line.productId || null}
                        onValueChange={(value) => value && update(line.key, { productId: value })}
                        placeholder="Elige un producto"
                        options={products.map((p) => ({
                          value: String(p.id),
                          label: p.name,
                          hint: `${p.available} en Almacén-Home${p.barcode ? ` · ${p.barcode}` : ""}`,
                        }))}
                      />
                    </div>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={product?.available}
                      placeholder="Und"
                      value={line.units}
                      // Never more than the Almacén has: the request is always doable.
                      onChange={(e) => {
                        const typed = e.target.value;
                        const capped =
                          product && Number(typed) > product.available ? String(product.available) : typed;
                        update(line.key, { units: capped });
                      }}
                      aria-label={`Unidades del producto ${index + 1}`}
                      className="w-20 shrink-0 text-right tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200 hover:text-rose-800 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
                      aria-label={`Quitar producto ${index + 1}`}
                      onClick={() =>
                        setLines((prev) =>
                          prev.length === 1 ? [newLine()] : prev.filter((l) => l.key !== line.key),
                        )
                      }
                    >
                      <XIcon />
                    </Button>
                  </div>
                  {product && (
                    <p className="px-1 text-xs text-muted-foreground">
                      En {toName} hay {atPoint ?? 0}
                      {product.minStock ? ` (mín. ${product.minStock})` : ""} · en Almacén-Home hay{" "}
                      {product.available} ·{" "}
                      <span className="font-medium text-foreground">máx. {product.available}</span>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => setLines((prev) => [...prev, newLine()])}
          >
            <PlusIcon data-icon="inline-start" />
            Agregar producto
          </Button>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="request-note">Nota (opcional)</Label>
            <Input
              id="request-note"
              placeholder="Ej. Para el fin de semana largo"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </FormDialogBody>
        <FormDialogFooter>
          <Button type="button" variant="outline" onClick={suggest} disabled={!destination} className="sm:mr-auto">
            <SparklesIcon data-icon="inline-start" />
            Sugerir lo que se acaba
          </Button>
          <DialogClose render={<Button variant="outline" />}>Cancelar</DialogClose>
          <Button onClick={send} disabled={isPending}>
            {isPending ? "Enviando..." : "Enviar pedido"}
          </Button>
        </FormDialogFooter>
      </DialogContent>
    </Dialog>
  );
}
