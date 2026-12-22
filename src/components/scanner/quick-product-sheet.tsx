"use client";

import {
  CameraIcon,
  CheckIcon,
  CircleAlertIcon,
  Loader2Icon,
  PackagePlusIcon,
  RefreshCwIcon,
  ScanBarcodeIcon,
  WifiOffIcon,
  XIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { listQuickCategories, quickCreateProduct } from "@/actions/products";
import { useProductImageUpload } from "@/components/admin/product-image-field";
import { CategoryGlyph } from "@/components/pos/category-glyph";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { groupCategories } from "@/domain/services/categories";
import { useIsOnline } from "@/hooks/use-online-status";
import { cn } from "@/lib/utils";
import { safeAction } from "@/lib/safe-action";

type CategoryOption = {
  id: number;
  name: string;
  parentId: number | null;
  icon: string | null;
  isActive: boolean;
};

// Loaded once per visit: the categories barely change while scanning.
let categoriesCache: CategoryOption[] | null = null;

// "Código no registrado → crear aquí". `offer(code)` opens the form for a
// code nobody registered yet; once saved, the screen's data is re-read and,
// as soon as the new code is in it, `onReady(code)` hands it back so the
// scan that started it counts (1 pack, 1 line) without scanning again.
export function useQuickProduct({
  knownCodes,
  onReady,
}: {
  // The codes the screen knows right now (units and packs).
  knownCodes: ReadonlyMap<string, unknown>;
  onReady: (code: string) => void;
}) {
  const [code, setCode] = useState<string | null>(null);
  // The code just registered, until the re-read screen data includes it.
  const waiting = useRef<string | null>(null);
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  });

  useEffect(() => {
    const created = waiting.current;
    if (created && knownCodes.has(created)) {
      waiting.current = null;
      ready.current(created);
    }
  }, [knownCodes]);

  return {
    // While the form is up, more reads from the camera are ignored.
    open: code !== null,
    offer: (scanned: string) => setCode(scanned),
    sheet: (
      <QuickProductSheet
        code={code}
        onClose={() => setCode(null)}
        onCreated={(created) => {
          setCode(null);
          waiting.current = created;
        }}
      />
    ),
  };
}

type Field = "name" | "categoryId" | "price";
type FieldErrors = Partial<Record<Field, string>>;

// Checked on the phone first, so a mistake is shown under its own field at
// once (the server checks it all again).
function validate(values: { name: string; categoryId: number | null; price: string }): FieldErrors {
  const errors: FieldErrors = {};
  if (values.name.trim().length < 2) errors.name = "Escribe el nombre como figura en el empaque.";
  if (values.categoryId === null) errors.categoryId = "Elige dónde se ubica en la tienda.";
  const price = Number(values.price);
  if (values.price.trim() === "" || !Number.isFinite(price) || price <= 0) {
    errors.price = "Escribe el precio al que se vende una unidad.";
  }
  return errors;
}

function QuickProductSheet({
  code,
  onClose,
  onCreated,
}: {
  code: string | null;
  onClose: () => void;
  onCreated: (code: string) => void;
}) {
  const router = useRouter();
  const online = useIsOnline();
  const [categories, setCategories] = useState<CategoryOption[] | null>(categoriesCache);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);

  // A fresh, empty form for each new code. The category is kept: a truck
  // usually brings several new products of the same kind.
  const [formFor, setFormFor] = useState<string | null>(null);
  if (code !== null && code !== formFor) {
    setFormFor(code);
    setName("");
    setPrice("");
    setImageUrl(null);
    setSubmitted(false);
    setServerError(null);
  }

  useEffect(() => {
    if (code === null || categories !== null || !online) return;
    let cancelled = false;
    void safeAction(() => listQuickCategories()).then((result) => {
      if (cancelled) return;
      if (result.ok) {
        categoriesCache = result.data;
        setCategories(result.data);
        setLoadError(null);
      } else {
        setLoadError(result.error);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [code, categories, online, loadAttempt]);

  // Errors show once "Registrar" was tried, and clear as each field is fixed.
  const errors = submitted ? validate({ name, categoryId, price }) : {};

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!code || saving) return;
    setSubmitted(true);
    setServerError(null);
    const found = validate({ name, categoryId, price });
    if (found.name) return nameRef.current?.focus();
    if (found.categoryId) return;
    if (found.price) return priceRef.current?.focus();

    setSaving(true);
    const result = await safeAction(() => quickCreateProduct({
      barcode: code,
      name,
      categoryId: categoryId ?? "",
      priceSale: price,
      imageUrl,
    }));
    setSaving(false);
    if (!result.ok) {
      setServerError(result.error);
      return;
    }
    toast.success("Producto registrado", {
      description: `${name.trim()} · contado 1 en la lista`,
    });
    router.refresh();
    onCreated(result.data.barcode);
  }

  const options = categories ?? [];
  const canSave = online && categories !== null && options.length > 0 && !uploading && !saving;

  return (
    <Sheet open={code !== null} onOpenChange={(open) => !open && !saving && onClose()}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        initialFocus={nameRef}
        className="mx-auto max-h-[92dvh] w-full gap-0 rounded-t-3xl p-0 sm:bottom-6 sm:max-w-lg sm:rounded-3xl sm:border"
      >
        <form onSubmit={save} noValidate className="flex max-h-[92dvh] min-h-0 flex-col">
          {/* Grab handle: reads as a sheet that slides away. */}
          <div aria-hidden className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/25 sm:hidden" />

          <SheetHeader className="flex-row items-start gap-3 px-4 pt-3 pb-4 sm:px-5 sm:pt-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <PackagePlusIcon className="size-6" aria-hidden />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <SheetTitle className="text-lg leading-tight">Producto nuevo</SheetTitle>
              <SheetDescription className="text-[0.8rem]">
                Este código no está registrado. Al guardarlo, este paquete ya queda contado en la lista.
              </SheetDescription>
              <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border bg-muted/60 px-2 py-1 font-mono text-sm font-semibold tracking-wider text-foreground">
                <ScanBarcodeIcon className="size-4 text-muted-foreground" aria-hidden />
                {code}
              </span>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon-lg"
              className="-mt-1 -mr-1 shrink-0"
              aria-label="Cerrar"
              disabled={saving}
              onClick={onClose}
            >
              <XIcon />
            </Button>
          </SheetHeader>

          <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto border-t px-4 py-5 sm:px-5">
            {!online && (
              <p className="flex items-start gap-2 rounded-xl bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200">
                <WifiOffIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                Sin internet. Conéctate para registrar productos nuevos; lo demás sigue funcionando.
              </p>
            )}

            <div className="flex items-start gap-4">
              <PhotoTile
                value={imageUrl}
                onChange={setImageUrl}
                onUploadingChange={setUploading}
                onError={setPhotoError}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Label htmlFor="quick-name" required>Nombre</Label>
                <Input
                  ref={nameRef}
                  id="quick-name"
                  data-scanner="off"
                  autoComplete="off"
                  autoCapitalize="sentences"
                  enterKeyHint="next"
                  placeholder="Leche Gloria Azul 400 g"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? "quick-name-error" : "quick-name-hint"}
                  className="h-12 text-base"
                />
                {errors.name ? (
                  <FieldError id="quick-name-error">{errors.name}</FieldError>
                ) : (
                  <p id="quick-name-hint" className="text-xs text-muted-foreground">
                    Marca, variedad y tamaño.
                  </p>
                )}
              </div>
            </div>

            {photoError && (
              <p
                role="alert"
                className="-mt-2 flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {photoError} La foto es opcional: puedes registrar sin ella.
                </span>
              </p>
            )}

            <div className="flex flex-col gap-2">
              <Label htmlFor="quick-category" required>Categoría</Label>
              {categories === null ? (
                <div className="flex h-12 items-center gap-2 rounded-lg border border-dashed px-3 text-sm text-muted-foreground">
                  {!online ? (
                    <>
                      <WifiOffIcon className="size-4" aria-hidden />
                      Las categorías se cargan cuando vuelva la señal.
                    </>
                  ) : loadError ? (
                    <>
                      <CircleAlertIcon className="size-4 text-destructive" aria-hidden />
                      <span className="flex-1">{loadError}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setLoadError(null);
                          setLoadAttempt((n) => n + 1);
                        }}
                      >
                        <RefreshCwIcon data-icon="inline-start" />
                        Reintentar
                      </Button>
                    </>
                  ) : (
                    <>
                      <Loader2Icon className="size-4 animate-spin" aria-hidden />
                      Cargando categorías…
                    </>
                  )}
                </div>
              ) : options.length === 0 ? (
                <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
                  No hay categorías activas. Pide al administrador que cree una.
                </p>
              ) : (
                <SearchableSelect
                  id="quick-category"
                  value={categoryId === null ? null : String(categoryId)}
                  onValueChange={(value) => value && setCategoryId(Number(value))}
                  placeholder="Elige la categoría"
                  searchPlaceholder="Buscar categoría…"
                  emptyText="Ninguna categoría coincide"
                  triggerClassName={cn(
                    "h-12 text-base",
                    errors.categoryId && "border-destructive ring-3 ring-destructive/20",
                  )}
                  options={groupCategories(options).map(({ category: c, depth }) => ({
                    value: String(c.id),
                    label: c.name,
                    hint:
                      depth === 1
                        ? `en ${options.find((p) => p.id === c.parentId)?.name ?? ""}`
                        : undefined,
                    indent: depth === 1,
                    icon: <CategoryGlyph icon={c.icon} />,
                  }))}
                />
              )}
              {errors.categoryId && <FieldError>{errors.categoryId}</FieldError>}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="quick-price" required>Precio de venta</Label>
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-0 flex w-12 items-center justify-center border-r text-base font-semibold text-muted-foreground"
                >
                  S/
                </span>
                <Input
                  ref={priceRef}
                  id="quick-price"
                  data-scanner="off"
                  type="number"
                  inputMode="decimal"
                  enterKeyHint="done"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  aria-invalid={errors.price ? true : undefined}
                  aria-describedby={errors.price ? "quick-price-error" : "quick-price-hint"}
                  className="h-12 pl-15 text-lg font-semibold tabular-nums"
                />
              </div>
              {errors.price ? (
                <FieldError id="quick-price-error">{errors.price}</FieldError>
              ) : (
                <p id="quick-price-hint" className="text-xs text-muted-foreground">
                  Por unidad. El precio de compra y las cajas se completan después en Productos.
                </p>
              )}
            </div>

            {serverError && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                {serverError}
              </p>
            )}
          </div>

          <div className="flex shrink-0 gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur sm:justify-end sm:px-5 sm:pb-5">
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-12 border border-destructive/40 px-4 font-semibold"
              disabled={saving}
              onClick={onClose}
            >
              <XIcon data-icon="inline-start" />
              Cancelar
            </Button>
            <Button
              type="submit"
              size="lg"
              className="h-12 flex-1 text-base sm:flex-none sm:px-6"
              disabled={!canSave}
            >
              {saving ? (
                <Loader2Icon className="animate-spin" data-icon="inline-start" />
              ) : (
                <CheckIcon data-icon="inline-start" />
              )}
              {saving ? "Registrando…" : uploading ? "Subiendo foto…" : "Registrar producto"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-1.5 text-xs font-medium text-destructive">
      <CircleAlertIcon className="size-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

// Square photo slot beside the name: one tap opens the back camera. The
// photo is optional; without it the product shows its category's icon.
function PhotoTile({
  value,
  onChange,
  onUploadingChange,
  onError,
}: {
  value: string | null;
  onChange: (url: string | null) => void;
  onUploadingChange: (uploading: boolean) => void;
  onError: (message: string | null) => void;
}) {
  const { inputRef, uploading, notice, setNotice, handleFile, accept } = useProductImageUpload({
    onChange,
    onUploadingChange,
  });
  const failed = notice?.kind === "error";
  const message = failed ? notice.message : null;
  // The full message goes under the whole row (this column is narrow).
  useEffect(() => {
    onError(message);
  }, [message, onError]);

  return (
    <div className="flex w-24 shrink-0 flex-col gap-1.5">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        capture="environment"
        className="sr-only"
        id="quick-photo"
        aria-label="Foto del producto"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        aria-label={value ? "Cambiar foto del producto" : "Tomar foto del producto (opcional)"}
        className={cn(
          "relative flex size-24 flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl text-muted-foreground transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          value
            ? "border bg-muted"
            : "border-2 border-dashed border-muted-foreground/30 bg-muted/40 hover:border-primary hover:text-primary",
          failed && "border-destructive text-destructive",
        )}
      >
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded product photo from our storage */}
            <img src={value} alt="" className="absolute inset-0 size-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[0.7rem] font-medium text-white">
              Cambiar
            </span>
          </>
        ) : (
          <>
            <CameraIcon className="size-7" aria-hidden />
            <span className="text-xs font-medium">Foto</span>
          </>
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-background/75">
            <Loader2Icon className="size-6 animate-spin text-foreground" aria-hidden />
          </span>
        )}
      </button>
      {failed ? (
        <button
          type="button"
          onClick={() => setNotice(null)}
          className="text-center text-xs font-medium text-destructive underline-offset-2 hover:underline"
        >
          Descartar
        </button>
      ) : value ? (
        <button
          type="button"
          disabled={uploading}
          onClick={() => {
            setNotice(null);
            onChange(null);
          }}
          className="text-center text-xs font-medium text-muted-foreground underline-offset-2 hover:text-destructive hover:underline"
        >
          Quitar
        </button>
      ) : (
        <span className="text-center text-[0.7rem] text-muted-foreground">Opcional</span>
      )}
    </div>
  );
}
