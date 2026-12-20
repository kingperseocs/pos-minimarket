"use client";

import { displayLocationName } from "@/domain/services/location-display";
import {
  CameraIcon,
  ClipboardPasteIcon,
  CupSodaIcon,
  ExternalLinkIcon,
  InfoIcon,
  MapPinIcon,
  PhoneIcon,
} from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createLocation, updateLocation } from "@/actions/locations";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
  type DialogHandle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  coordinatesFromMapsUrl,
  directionsUrl,
  type LocationKind,
  type PointLocation,
} from "@/domain/entities/location";
import { useFormDraft } from "@/hooks/use-form-draft";
import { cn } from "@/lib/utils";
import {
  FORM_DIALOG_CONTENT,
  FormDialogBody,
  FormDialogFooter,
  FormDialogHeader,
  FormSection,
  toastCleared,
} from "../form-dialog";
import { LOCATION_KIND_ICONS } from "./location-kind";
import { LocationPhotosField, type PhotoValue } from "./location-photos-field";
import { safeAction } from "@/lib/safe-action";

const FIELDS = [
  "name",
  "description",
  "address",
  "reference",
  "mapsUrl",
  "latitude",
  "longitude",
  "machineCode",
  "machineModel",
  "machineChannels",
  "contactName",
  "contactPhone",
  "restockHours",
] as const;
type Field = (typeof FIELDS)[number];
type Values = Record<Field, string>;
type FormState = { values: Values; kind: LocationKind; photos: PhotoValue[] };

function savedState(location?: PointLocation, canCreateStore = false): FormState {
  return {
    values: Object.fromEntries(
      FIELDS.map((field) => {
        const value = location?.[field];
        return [field, value === null || value === undefined ? "" : String(value)];
      }),
    ) as Values,
    kind: location?.kind ?? (canCreateStore ? "store" : "vending"),
    photos: location?.photos.map(({ key, url }) => ({ key, url })) ?? [],
  };
}

function Field({
  id,
  label,
  hint,
  required,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id} required={required} optional={!required}>
        {label}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

// Create or edit a point of sale (or edit the Almacén's details). The kind
// of the Almacén and of the kiosk is fixed: stock and the till rely on it.
export function LocationForm({
  location,
  canCreateStore = false,
  trigger,
  handle,
}: {
  location?: PointLocation;
  // No kiosk yet: a new point may be the kiosk.
  canCreateStore?: boolean;
  trigger?: React.ReactElement;
  handle?: DialogHandle;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState<FormState>(() => savedState(location, canCreateStore));
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = savedState(location, canCreateStore);
  const draft = useFormDraft<FormState>({
    key: `location:${location?.id ?? "new"}`,
    values: form,
    baseline: saved,
    enabled: open,
  });

  const { values, kind, photos } = form;
  const kindLocked = location !== undefined && location.kind !== "vending";
  const kindOptions: LocationKind[] = kindLocked
    ? [location.kind]
    : canCreateStore && !location
      ? ["store", "vending"]
      : ["vending"];

  const set =
    (field: Field) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, values: { ...prev.values, [field]: event.target.value } }));

  function applyForm(next: FormState) {
    setForm({
      ...saved,
      ...next,
      values: { ...saved.values, ...next.values },
      kind: kindLocked ? saved.kind : (next.kind ?? saved.kind),
    });
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      applyForm(draft.restore() ?? saved);
      setError(null);
    }
    setOpen(next);
  }

  function handleClear() {
    const before = form;
    applyForm(saved);
    draft.clear();
    setError(null);
    toastCleared(() => applyForm(before), location ? "Cambios deshechos" : "Campos limpiados");
  }

  // "Pegar enlace": reads the clipboard, keeps the link and takes the
  // coordinates out of it when Google Maps put them there.
  async function pasteMapsLink() {
    let text = "";
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      toast.error("No se pudo leer el portapapeles: pega el enlace en el campo con Ctrl+V");
      return;
    }
    if (!/^https?:\/\//i.test(text)) {
      toast.error("Lo copiado no es un enlace. En Google Maps toca Compartir → Copiar enlace");
      return;
    }
    applyMapsLink(text);
  }

  function applyMapsLink(url: string) {
    const coordinates = coordinatesFromMapsUrl(url);
    setForm((prev) => ({
      ...prev,
      values: {
        ...prev.values,
        mapsUrl: url,
        ...(coordinates
          ? { latitude: String(coordinates.latitude), longitude: String(coordinates.longitude) }
          : {}),
      },
    }));
    if (coordinates) toast.success("Coordenadas tomadas del enlace");
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const input = {
        ...values,
        kind,
        sortOrder: location?.sortOrder ?? 0,
        photoKeys: photos.map((p) => p.key),
      };
      const result = location
        ? await safeAction(() => updateLocation({ id: location.id, ...input }))
        : await safeAction(() => createLocation(input));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(location ? `${values.name.trim()} actualizada` : `${values.name.trim()} creada`);
      draft.clear();
      setOpen(false);
    });
  }

  const mapsHref = directionsUrl({
    mapsUrl: values.mapsUrl.trim() || null,
    latitude: values.latitude ? Number(values.latitude) : null,
    longitude: values.longitude ? Number(values.longitude) : null,
    address: null,
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} handle={handle} disablePointerDismissal>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent className={cn(FORM_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <FormDialogHeader
          icon={MapPinIcon}
          title={location ? `Editar ${displayLocationName(location.name)}` : "Nueva ubicación"}
          description={
            location?.kind === "warehouse"
              ? "Almacén-Home guarda la mercadería; no vende."
              : "Un lugar donde se venden los productos."
          }
        />
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <FormDialogBody className="gap-6">
            <FormSection icon={InfoIcon} title="Datos">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  id="location-name"
                  label="Nombre"
                  required
                  hint={
                    displayLocationName(values.name) !== values.name
                      ? `En pantalla se muestra como ${displayLocationName(values.name)}`
                      : "Ej. Máquina Senati, Quiosco Aeropuerto"
                  }
                >
                  <Input
                    id="location-name"
                    value={values.name}
                    onChange={set("name")}
                    maxLength={80}
                    required
                    autoComplete="off"
                  />
                </Field>
                <div className="flex flex-col gap-1.5">
                  <Label id="location-kind-label">Tipo</Label>
                  <ToggleGroup
                    aria-labelledby="location-kind-label"
                    value={[kind]}
                    onValueChange={(next) => {
                      const value = (next as string[])[0] as LocationKind | undefined;
                      if (value) setForm((prev) => ({ ...prev, kind: value }));
                    }}
                    variant="outline"
                    spacing={1}
                    className="grid w-full"
                    style={{ gridTemplateColumns: `repeat(${kindOptions.length}, minmax(0, 1fr))` }}
                    disabled={kindLocked}
                  >
                    {kindOptions.map((option) => {
                      const Icon = LOCATION_KIND_ICONS[option];
                      return (
                        <ToggleGroupItem
                          key={option}
                          value={option}
                          className="h-9 gap-1.5 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                        >
                          <Icon />
                          {option === "store" ? "Quiosco" : option === "vending" ? "Máquina" : "Almacén-Home"}
                        </ToggleGroupItem>
                      );
                    })}
                  </ToggleGroup>
                  {kindLocked && (
                    <p className="text-xs text-muted-foreground">
                      {location.kind === "store"
                        ? "Es el quiosco con caja: su tipo no cambia."
                        : "Almacén-Home no cambia de tipo."}
                    </p>
                  )}
                </div>
                <Field id="location-description" label="Descripción" className="sm:col-span-2">
                  <Textarea
                    id="location-description"
                    value={values.description}
                    onChange={set("description")}
                    maxLength={500}
                    rows={2}
                    placeholder="Ej. Máquina de snacks y bebidas en el pabellón B"
                  />
                </Field>
              </div>
            </FormSection>

            <FormSection icon={MapPinIcon} title="Ubicación">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="location-address" label="Dirección">
                  <Input id="location-address" value={values.address} onChange={set("address")} maxLength={200} />
                </Field>
                <Field id="location-reference" label="Referencia">
                  <Input
                    id="location-reference"
                    value={values.reference}
                    onChange={set("reference")}
                    maxLength={200}
                    placeholder="Ej. Frente a la cafetería"
                  />
                </Field>
                <Field
                  id="location-maps"
                  label="Enlace de Google Maps"
                  className="sm:col-span-2"
                  hint="En Google Maps toca Compartir → Copiar enlace y pégalo aquí."
                >
                  <div className="flex gap-2">
                    <Input
                      id="location-maps"
                      type="url"
                      inputMode="url"
                      value={values.mapsUrl}
                      onChange={set("mapsUrl")}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData("text").trim();
                        if (/^https?:\/\//i.test(text)) {
                          e.preventDefault();
                          applyMapsLink(text);
                        }
                      }}
                      maxLength={500}
                      placeholder="https://maps.app.goo.gl/…"
                    />
                    <Button type="button" variant="outline" onClick={pasteMapsLink}>
                      <ClipboardPasteIcon data-icon="inline-start" />
                      Pegar
                    </Button>
                    {mapsHref && (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        nativeButton={false}
                        aria-label="Abrir en Google Maps"
                        title="Abrir en Google Maps"
                        render={<a href={mapsHref} target="_blank" rel="noopener noreferrer" />}
                      >
                        <ExternalLinkIcon />
                      </Button>
                    )}
                  </div>
                </Field>
                <Field id="location-latitude" label="Latitud" hint="Ej. -9.930654">
                  <Input
                    id="location-latitude"
                    inputMode="decimal"
                    value={values.latitude}
                    onChange={set("latitude")}
                    maxLength={14}
                  />
                </Field>
                <Field id="location-longitude" label="Longitud" hint="Ej. -76.242219">
                  <Input
                    id="location-longitude"
                    inputMode="decimal"
                    value={values.longitude}
                    onChange={set("longitude")}
                    maxLength={14}
                  />
                </Field>
              </div>
            </FormSection>

            {kind === "vending" && (
              <FormSection icon={CupSodaIcon} title="Máquina" description="como figura en la plataforma del proveedor">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field id="location-machine-code" label="Código o serie">
                    <Input
                      id="location-machine-code"
                      value={values.machineCode}
                      onChange={set("machineCode")}
                      maxLength={80}
                      autoComplete="off"
                    />
                  </Field>
                  <Field id="location-machine-model" label="Modelo">
                    <Input
                      id="location-machine-model"
                      value={values.machineModel}
                      onChange={set("machineModel")}
                      maxLength={80}
                    />
                  </Field>
                  <Field id="location-machine-channels" label="Canales" hint="Espirales o carriles">
                    <Input
                      id="location-machine-channels"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={500}
                      value={values.machineChannels}
                      onChange={set("machineChannels")}
                    />
                  </Field>
                </div>
              </FormSection>
            )}

            <FormSection icon={PhoneIcon} title="Contacto">
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="location-contact" label="Encargado o contacto">
                  <Input id="location-contact" value={values.contactName} onChange={set("contactName")} maxLength={80} />
                </Field>
                <Field id="location-phone" label="Celular">
                  <Input
                    id="location-phone"
                    type="tel"
                    inputMode="tel"
                    value={values.contactPhone}
                    onChange={set("contactPhone")}
                    maxLength={30}
                  />
                </Field>
                <Field id="location-hours" label="Horario para reponer" hint="Ej. Lun a sáb, 7 a 9 am">
                  <Input id="location-hours" value={values.restockHours} onChange={set("restockHours")} maxLength={120} />
                </Field>
              </div>
            </FormSection>

            <FormSection icon={CameraIcon} title="Fotos">
              <LocationPhotosField
                value={photos}
                onChange={(next) => setForm((prev) => ({ ...prev, photos: next }))}
                onBusyChange={setUploading}
              />
            </FormSection>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </FormDialogBody>
          <FormDialogFooter
            onClear={handleClear}
            clearLabel={location ? "Deshacer cambios" : "Limpiar"}
            clearDisabled={isPending}
            draftStatus={draft.status}
          >
            <DialogClose render={<Button type="button" variant="outline" />} disabled={isPending}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={isPending || uploading}>
              {isPending ? "Guardando..." : uploading ? "Subiendo foto..." : "Guardar"}
            </Button>
          </FormDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
