"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createProduct, updateProduct } from "@/actions/products";
import { Button } from "@/components/ui/button";
import { CoinsIcon, PackageIcon, PackageOpenIcon, TagIcon } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
  type DialogHandle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { effectiveCriticalStock, effectiveMinStock } from "@/domain/services/stock-alert";
import {
  FORM_DIALOG_CONTENT,
  FormDialogFooter,
  FormDialogHeader,
  FormSection,
  RequiredLegend,
  toastCleared,
} from "./form-dialog";
import { useFormDraft } from "@/hooks/use-form-draft";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { groupCategories } from "@/domain/services/categories";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CategoryGlyph } from "@/components/pos/category-glyph";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { ProductImageField } from "./product-image-field";
import {
  EMPTY_PACKAGING,
  PackagingField,
  type PackagingValue,
  packagingInput,
} from "./packaging-field";
import type { NetUnit } from "@/domain/services/packaging";
import { IGV_AFFECTATIONS, IGV_AFFECTATION_LABELS, type IgvAffectation } from "@/domain/entities/sale-document";
import { PriceCostInfo, PriceSaleInfo } from "./price-info";
import { ProfitPreview } from "./profit-preview";
import { safeAction } from "@/lib/safe-action";

type Product = {
  id: number;
  name: string;
  barcode: string | null;
  description: string | null;
  categoryId: number;
  priceSale: string;
  // Precio de compra; null = not entered yet.
  priceCost: string | null;
  // Expiry control set on the product; null = follow the category.
  tracksExpiry: boolean | null;
  // Low-stock threshold set on the product; null = the category's.
  minStock?: number | null;
  // "Crítico" level set on the product; null = the category's.
  criticalStock?: number | null;
  // Kiosk counter (mostrador) minimum set on the product; null = the category's.
  counterMin?: number | null;
  imageUrl: string | null;
  netContent?: string | null;
  netContentUnit?: NetUnit | null;
  igvAffectation?: IgvAffectation;
  // Its presentations: the catalog format only creates them when there are
  // none yet.
  presentations?: { name: string; unitsTotal: number; isActive: boolean }[];
};

export type CategoryOption = {
  id: number;
  name: string;
  // Main category it belongs to (null: a main category).
  parentId: number | null;
  icon: string | null;
  isActive: boolean;
  tracksExpiry: boolean;
  // Default low-stock threshold of its products.
  minStock: number;
  // Default critical level; null = half the minimum.
  criticalStock?: number | null;
  // Default counter (mostrador) minimum; null = 1.
  counterMin?: number | null;
};

const EXPIRY_CHOICES = { inherit: null, yes: true, no: false } as const;
type ExpiryChoice = keyof typeof EXPIRY_CHOICES;
const toExpiryChoice = (value: boolean | null | undefined): ExpiryChoice =>
  value === true ? "yes" : value === false ? "no" : "inherit";

// Fire-and-forget: an upload that never made it into a product. keepalive
// lets the request finish even if the page is navigating away.
function discardUpload(url: string) {
  void fetch("/api/uploads/product-image", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
    keepalive: true,
  }).catch(() => {});
}

export function ProductForm({
  product,
  categories,
  defaultCategoryId,
  trigger,
  handle,
}: {
  product?: Product;
  categories: CategoryOption[];
  // Preselected for new products (e.g. when the list is filtered by one).
  defaultCategoryId?: number;
  trigger?: React.ReactNode;
  // Without a trigger, opened through `handle` (a row's "⋮" menu).
  handle?: DialogHandle;
}) {
  const savedImageUrl = product?.imageUrl ?? null;

  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(product?.name ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  // Active categories, plus the product's current one if it was deactivated
  // meanwhile, so editing other fields doesn't force a recategorization.
  const options = categories.filter(
    (c) => c.isActive || c.id === product?.categoryId,
  );
  const initialCategoryId =
    product?.categoryId ??
    options.find((c) => c.id === defaultCategoryId)?.id ??
    options[0]?.id ??
    null;
  const [categoryId, setCategoryId] = useState<number | null>(initialCategoryId);
  const [priceSale, setPriceSale] = useState(product?.priceSale ?? "");
  const [priceCost, setPriceCost] = useState(product?.priceCost ?? "");
  const [expiry, setExpiry] = useState<ExpiryChoice>(
    toExpiryChoice(product?.tracksExpiry),
  );
  const [minStock, setMinStock] = useState(product?.minStock?.toString() ?? "");
  const [criticalStock, setCriticalStock] = useState(product?.criticalStock?.toString() ?? "");
  const [counterMin, setCounterMin] = useState(product?.counterMin?.toString() ?? "");
  const [imageUrl, setImageUrl] = useState(savedImageUrl);
  const [igvAffectation, setIgvAffectation] = useState<IgvAffectation>(product?.igvAffectation ?? "10");
  const [uploading, setUploading] = useState(false);

  const savedPackaging: PackagingValue = {
    ...EMPTY_PACKAGING,
    netContent: product?.netContent ?? "",
    netUnit: product?.netContentUnit ?? "",
  };
  const [packaging, setPackaging] = useState<PackagingValue>(savedPackaging);
  const existingPresentations = (product?.presentations ?? []).filter(
    (p) => p.isActive,
  );

  const savedForm = {
    packaging: savedPackaging,
    name: product?.name ?? "",
    barcode: product?.barcode ?? "",
    description: product?.description ?? "",
    categoryId: initialCategoryId as number | null,
    priceSale: product?.priceSale ?? "",
    priceCost: product?.priceCost ?? "",
    expiry: toExpiryChoice(product?.tracksExpiry),
    minStock: product?.minStock?.toString() ?? "",
    criticalStock: product?.criticalStock?.toString() ?? "",
    counterMin: product?.counterMin?.toString() ?? "",
    imageUrl: savedImageUrl,
  };
  type FormState = typeof savedForm;
  const form: FormState = {
    packaging,
    name,
    barcode,
    description,
    categoryId,
    priceSale,
    priceCost,
    expiry,
    minStock,
    criticalStock,
    counterMin,
    imageUrl,
  };
  // Unsaved changes — including a photo already uploaded — survive closing
  // the dialog by accident.
  const draft = useFormDraft({
    key: `product:${product?.id ?? "new"}`,
    values: form,
    baseline: savedForm,
    enabled: open,
  });

  function applyForm(next: FormState) {
    const merged = { ...savedForm, ...next };
    // A draft from before multiple formats has no `formats` list.
    setPackaging({
      ...EMPTY_PACKAGING,
      ...merged.packaging,
      formats: Array.isArray(merged.packaging?.formats) ? merged.packaging.formats : [],
    });
    setName(merged.name);
    setBarcode(merged.barcode);
    setDescription(merged.description);
    // The category may have been deactivated or deleted since.
    setCategoryId(
      options.some((c) => c.id === merged.categoryId)
        ? merged.categoryId
        : initialCategoryId,
    );
    setPriceSale(merged.priceSale);
    setPriceCost(merged.priceCost);
    setExpiry(merged.expiry);
    setMinStock(merged.minStock ?? "");
    setCriticalStock(merged.criticalStock ?? "");
    setCounterMin(merged.counterMin ?? "");
    setImageUrl(merged.imageUrl);
  }

  // The current photo is an unsaved upload (not the product's stored one).
  const hasUnsavedUpload = imageUrl !== null && imageUrl !== savedImageUrl;

  function handleImageChange(next: string | null) {
    // Replacing/removing a photo uploaded in this session: nothing references
    // it yet, so delete it now. The product's saved photo is only deleted by
    // the server once the new one is actually saved.
    if (hasUnsavedUpload) discardUpload(imageUrl);
    setImageUrl(next);
  }

  function handleOpenChange(next: boolean) {
    // Closing mid-upload would orphan the file that is still arriving.
    if (!next && uploading) return;
    if (next) {
      // What was left unsaved last time (photo included), else what is saved.
      applyForm(draft.restore() ?? savedForm);
    }
    setOpen(next);
  }

  function handleClear() {
    // Nothing references an unsaved upload: delete it now. No undo for the
    // photo, so it is only restored without it.
    if (hasUnsavedUpload) discardUpload(imageUrl);
    const before = { ...form, imageUrl: savedImageUrl };
    applyForm(savedForm);
    draft.clear();
    toastCleared(
      () => applyForm(before),
      product ? "Cambios deshechos" : "Campos limpiados",
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      const input = {
        name,
        barcode,
        description,
        categoryId,
        priceSale,
        priceCost,
        tracksExpiry: EXPIRY_CHOICES[expiry],
        minStock,
        criticalStock,
        counterMin,
        imageUrl,
        netContent: packaging.netContent,
        netContentUnit: packaging.netUnit,
        igvAffectation,
        // Presentations from the catalog formats, only while there are none.
        packaging: existingPresentations.length === 0 ? packagingInput(packaging) : null,
      };
      try {
        const result = product
          ? await safeAction(() => updateProduct({ id: product.id, ...input }))
          : await safeAction(() => createProduct(input));

        if (!result.ok) {
          // Business-rule message from the server (e.g. inactive category, a
          // barcode too short): a toast, so it's seen wherever the form is
          // scrolled.
          toast.error(result.error, { id: "product-form-error" });
          return;
        }
        toast.success(product ? "Producto actualizado" : "Producto creado");
        draft.clear();
        // Closed directly (not via handleOpenChange): the photo is saved now.
        setOpen(false);
      } catch {
        toast.error("No se pudo guardar el producto");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      handle={handle}
      // A stray tap on the backdrop must not throw away a half-filled form:
      // close only with X, Cancelar or Esc.
      disablePointerDismissal
    >
      {trigger && <DialogTrigger render={trigger as React.ReactElement} />}
      {/* Never taller than the screen: header and footer stay put, only the
          fields scroll — so X, Cancelar and Guardar are always visible. */}
      <DialogContent className={cn(FORM_DIALOG_CONTENT, "sm:max-w-2xl lg:max-w-5xl")}>
        <FormDialogHeader
          icon={PackageIcon}
          title={product ? "Editar producto" : "Nuevo producto"}
          description="Lo que se vende en la caja: foto, precio y vencimiento."
        />
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
            <RequiredLegend />
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-5">
                <FormSection icon={TagIcon} title="Datos del producto">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:grid-cols-1">
                    <ProductImageField
                      value={imageUrl}
                      onChange={handleImageChange}
                      onUploadingChange={setUploading}
                    />
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="name" required>Nombre</Label>
                        <Input
                          id="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          className="h-10"
                        />
                      </div>
                      <div className="flex flex-col gap-2">
                        <Label htmlFor="barcode">Código de barras de la unidad</Label>
                        <Input
                          id="barcode"
                          inputMode="numeric"
                          placeholder="Toca aquí y dispara el lector"
                          value={barcode}
                          onChange={(e) => setBarcode(e.target.value)}
                          // The reader ends every code with Enter: it fills the field,
                          // it must not save the half-filled form.
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.preventDefault();
                          }}
                          className="h-10 font-mono"
                        />
                        <p className="text-xs text-muted-foreground">
                          El de la botella o el paquete suelto. El de la caja o display va en
                          Presentaciones.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="description">Descripción</Label>
                      <Input
                        id="description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        className="h-10"
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <Label htmlFor="category" required>Categoría</Label>
                      {options.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                          No hay categorías activas. Crea una en{" "}
                          <Link href="/admin/categories" className="underline">
                            Categorías
                          </Link>{" "}
                          antes de agregar productos.
                        </p>
                      ) : (
                        <SearchableSelect
                          id="category"
                          value={categoryId === null ? null : String(categoryId)}
                          onValueChange={(value) => value && setCategoryId(Number(value))}
                          placeholder="Elige la categoría"
                          searchPlaceholder="Buscar categoría…"
                          emptyText="Ninguna categoría coincide"
                          triggerClassName="h-10"
                          // Subcategories indented under their main one, which
                          // is also searchable ("galletas" finds its subcategories).
                          options={groupCategories(options).map(({ category: c, depth }) => ({
                            value: String(c.id),
                            label: `${c.name}${c.isActive ? "" : " (inactiva)"}`,
                            hint:
                              depth === 1
                                ? `en ${options.find((p) => p.id === c.parentId)?.name ?? ""}`
                                : undefined,
                            indent: depth === 1,
                            icon: <CategoryGlyph icon={c.icon} />,
                          }))}
                        />
                      )}
                    </div>
                  </div>
                </FormSection>

                <FormSection icon={CoinsIcon} title="Precio y vencimiento">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex items-center gap-1">
                        <Label htmlFor="priceCost">Precio de compra (S/)</Label>
                        <PriceCostInfo
                          priceCost={priceCost === "" ? null : Number(priceCost) || null}
                        />
                      </div>
                      <Input
                        id="priceCost"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        placeholder="De 1 unidad"
                        value={priceCost}
                        onChange={(e) => setPriceCost(e.target.value)}
                        className="h-10 tabular-nums"
                      />
                    </div>
                    <div className="flex min-w-0 flex-col gap-2">
                      <div className="flex items-center gap-1">
                        <Label htmlFor="priceSale" required>Precio de venta (S/)</Label>
                        <PriceSaleInfo
                          priceSale={Number(priceSale) || 0}
                          priceCost={priceCost === "" ? null : Number(priceCost)}
                        />
                      </div>
                      <Input
                        id="priceSale"
                        type="number"
                        inputMode="decimal"
                        step="0.10"
                        min="0"
                        value={priceSale}
                        onChange={(e) => setPriceSale(e.target.value)}
                        required
                        className="h-10 tabular-nums"
                      />
                    </div>
                  </div>
                  <ProfitPreview
                    priceSale={Number(priceSale) || 0}
                    priceCost={priceCost === "" ? null : Number(priceCost)}
                  />
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="product-igv">IGV en la boleta / factura</Label>
                    <Select
                      items={IGV_AFFECTATIONS.map((a) => ({ value: a, label: IGV_AFFECTATION_LABELS[a] }))}
                      value={igvAffectation}
                      onValueChange={(next) => next && setIgvAffectation(next as IgvAffectation)}
                    >
                      <SelectTrigger id="product-igv" className="h-10 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {IGV_AFFECTATIONS.map((a) => (
                          <SelectItem key={a} value={a}>
                            {IGV_AFFECTATION_LABELS[a]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      Gravado por defecto. Cámbialo solo si tu contador lo indica; el ajuste global de
                      Comprobantes → Configuración tiene prioridad.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label id="product-expiry-label">Fecha de vencimiento</Label>
                    <ToggleGroup
                      aria-labelledby="product-expiry-label"
                      value={[expiry]}
                      onValueChange={(next) => {
                        const [choice] = next as ExpiryChoice[];
                        if (choice) setExpiry(choice);
                      }}
                      variant="outline"
                      spacing={1}
                      className="grid w-full grid-cols-3"
                    >
                      {(
                        [
                          [
                            "inherit",
                            `Como la categoría (${
                              categories.find((c) => c.id === categoryId)?.tracksExpiry
                                ? "vence"
                                : "no vence"
                            })`,
                          ],
                          ["yes", "Sí vence"],
                          ["no", "No vence"],
                        ] as const
                      ).map(([value, label]) => (
                        <ToggleGroupItem
                          key={value}
                          value={value}
                          className="h-auto min-h-10 w-full min-w-0 py-1.5 text-xs whitespace-normal aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                        >
                          {label}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  </div>
                  <StockLevelsFields
                    category={categories.find((c) => c.id === categoryId) ?? null}
                    minStock={minStock}
                    criticalStock={criticalStock}
                    onMinStockChange={setMinStock}
                    onCriticalStockChange={setCriticalStock}
                  />
                  <CounterMinField
                    category={categories.find((c) => c.id === categoryId) ?? null}
                    value={counterMin}
                    onChange={setCounterMin}
                  />
                </FormSection>
              </div>

              <div className="flex min-w-0 flex-col gap-5">
                <FormSection
                  icon={PackageOpenIcon}
                  title="Empaque del proveedor"
                  description="cómo te lo venden"
                >
                  <PackagingField
                    value={packaging}
                    onChange={setPackaging}
                    existing={existingPresentations}
                  />
                </FormSection>
              </div>
            </div>
          </div>
          <FormDialogFooter
            onClear={handleClear}
            clearLabel={product ? "Deshacer cambios" : "Limpiar"}
            clearDisabled={isPending || uploading}
            draftStatus={draft.status}
          >
            <DialogClose
              render={<Button type="button" variant="outline" />}
              disabled={isPending || uploading}
            >
              Cancelar
            </DialogClose>
            <Button
              type="submit"
              disabled={isPending || uploading || options.length === 0}
            >
              {isPending ? "Guardando..." : "Guardar"}
            </Button>
          </FormDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// "Stock mínimo" (yellow) and "Stock crítico" (orange), side by side. Blank
// follows the category; the placeholders say what that means for this one.
function StockLevelsFields({
  category,
  minStock,
  criticalStock,
  onMinStockChange,
  onCriticalStockChange,
}: {
  category: CategoryOption | null;
  minStock: string;
  criticalStock: string;
  onMinStockChange: (value: string) => void;
  onCriticalStockChange: (value: string) => void;
}) {
  const ownMin = minStock.trim() === "" ? null : Number(minStock);
  const min = category ? effectiveMinStock(ownMin, category.minStock) : ownMin;
  const ownCritical = criticalStock.trim() === "" ? null : Number(criticalStock);
  const inheritedCritical =
    category && min !== null ? effectiveCriticalStock(null, category.criticalStock, min) : null;
  const criticalTooHigh = ownCritical !== null && min !== null && ownCritical >= min && min > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="product-min-stock" optional>
            Stock mínimo
          </Label>
          <Input
            id="product-min-stock"
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            step={1}
            value={minStock}
            onChange={(e) => onMinStockChange(e.target.value)}
            placeholder={category ? `Categoría: ${category.minStock}` : "Como la categoría"}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="product-critical-stock" optional>
            Stock crítico
          </Label>
          <Input
            id="product-critical-stock"
            type="number"
            inputMode="numeric"
            min={0}
            max={9999}
            step={1}
            value={criticalStock}
            onChange={(e) => onCriticalStockChange(e.target.value)}
            aria-invalid={criticalTooHigh || undefined}
            placeholder={
              inheritedCritical === null
                ? "Como la categoría"
                : category?.criticalStock == null
                  ? `Auto: ${inheritedCritical}`
                  : `Categoría: ${inheritedCritical}`
            }
          />
        </div>
      </div>
      {criticalTooHigh ? (
        <p className="text-xs text-destructive">El stock crítico debe ser menor al mínimo ({min}).</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Con el mínimo o menos se pinta amarillo; con el crítico o menos, naranja; sin unidades, rojo
          (Corpac-Hco y Almacén-Home por separado). Vacío = el de la categoría.
        </p>
      )}
    </div>
  );
}

// "Mínimo en mostrador": under it the cashier is told to bring more from the
// kiosk's backroom. Blank follows the category (or 1: only when it runs out).
function CounterMinField({
  category,
  value,
  onChange,
}: {
  category: CategoryOption | null;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor="product-counter-min" optional>
        Mínimo en mostrador
      </Label>
      <Input
        id="product-counter-min"
        type="number"
        inputMode="numeric"
        min={0}
        max={9999}
        step={1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={category?.counterMin != null ? `Categoría: ${category.counterMin}` : "1"}
      />
      <p className="text-xs text-muted-foreground">
        La caja vende solo lo del mostrador. Con menos de esto, se le avisa al cajero que saque más del depósito.
      </p>
    </div>
  );
}
