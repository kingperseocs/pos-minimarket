"use client";

import { CheckIcon, ListChecksIcon, SearchIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { TransferProductOption } from "./transfer-form";

const fold = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Many products at once: one tap ticks each, and they all go to the list
// together, so the keeper only sets how many and in what.
export function TransferProductPicker({
  products,
  inList,
  onAdd,
}: {
  products: TransferProductOption[];
  // Product ids already on the transfer: shown ticked, not added twice.
  inList: string[];
  onAdd: (productIds: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const visible = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return products;
    return products.filter((p) => {
      const text = fold(`${p.name} ${p.barcode ?? ""}`);
      return words.every((w) => text.includes(w));
    });
  }, [products, query]);

  function openPicker() {
    setQuery("");
    setPicked([]);
    setOpen(true);
  }

  function toggle(id: string) {
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function confirm() {
    // In the order of the catalogue, as the keeper saw them.
    onAdd(products.map((p) => String(p.id)).filter((id) => picked.includes(id)));
    setOpen(false);
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={openPicker}>
        <ListChecksIcon data-icon="inline-start" />
        Elegir varios productos
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="mx-auto max-h-[92dvh] w-full gap-0 rounded-t-3xl p-0 sm:bottom-6 sm:max-w-lg sm:rounded-3xl sm:border"
        >
          <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" />
          <SheetHeader className="flex-row items-start gap-3 px-4 pt-3 pb-3 sm:px-5 sm:pt-5">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <SheetTitle className="text-lg">Elegir productos</SheetTitle>
              <SheetDescription>
                Toca cada producto que llevas. Luego solo pones cuántos y en qué presentación.
              </SheetDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="-mt-1 -mr-2 shrink-0"
              aria-label="Cerrar"
              onClick={() => setOpen(false)}
            >
              <XIcon />
            </Button>
          </SheetHeader>

          <div className="px-4 pb-3 sm:px-5">
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre o código…"
                aria-label="Buscar producto"
                className="h-11 pl-9"
              />
            </div>
          </div>

          <ul className="min-h-0 flex-1 divide-y overflow-y-auto border-y" aria-label="Productos de Almacén-Home">
            {visible.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">Ningún producto coincide</li>
            )}
            {visible.map((product) => {
              const id = String(product.id);
              const already = inList.includes(id);
              const on = already || picked.includes(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    disabled={already}
                    onClick={() => toggle(id)}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors sm:px-5",
                      on ? "bg-primary/5" : "hover:bg-muted/60",
                      already && "cursor-default opacity-60",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
                      )}
                    >
                      {on && <CheckIcon className="size-4" strokeWidth={3} />}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{product.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {already ? "Ya está en la lista" : `${product.available} und en Almacén-Home`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-12 border border-destructive/40 px-4 font-semibold"
              onClick={() => setOpen(false)}
            >
              <XIcon data-icon="inline-start" />
              Cancelar
            </Button>
            <Button type="button" size="lg" className="h-12 flex-1 text-base" disabled={picked.length === 0} onClick={confirm}>
              <CheckIcon data-icon="inline-start" />
              {picked.length === 0
                ? "Agregar"
                : `Agregar ${picked.length} ${picked.length === 1 ? "producto" : "productos"}`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
