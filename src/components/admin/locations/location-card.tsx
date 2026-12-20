"use client";

import { displayLocationName } from "@/domain/services/location-display";
import {
  ArrowRightLeftIcon,
  EyeIcon,
  MapPinIcon,
  NavigationIcon,
  RotateCcwIcon,
  SquarePenIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { setLocationActive } from "@/actions/locations";
import { RowActions } from "@/components/admin/row-actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  createAlertDialogHandle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { createDialogHandle } from "@/components/ui/dialog";
import {
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { directionsUrl, type PointLocation } from "@/domain/entities/location";
import { cn } from "@/lib/utils";
import { LocationForm } from "./location-form";
import { LocationKindBadge } from "./location-kind";
import { PhotoCarousel } from "./photo-carousel";
import { safeAction } from "@/lib/safe-action";

const relative = new Intl.RelativeTimeFormat("es-PE", { numeric: "auto" });

// "hoy", "ayer", "hace 3 días", "hace 2 meses".
export function sinceLabel(date: Date | null, now = new Date()) {
  if (!date) return "Nunca";
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days < 30) return relative.format(-days, "day");
  return relative.format(-Math.round(days / 30), "month");
}
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

const number = new Intl.NumberFormat("es-PE");

export function LocationCard({ location }: { location: PointLocation }) {
  const [isPending, startTransition] = useTransition();
  const [editDialog] = useState(createDialogHandle);
  const [confirmDialog] = useState(createAlertDialogHandle);
  const directions = directionsUrl(location);
  const sells = location.kind !== "warehouse";
  const detailHref = `/admin/ubicaciones/${location.id}` as const;

  function toggle() {
    startTransition(async () => {
      const result = await safeAction(() => setLocationActive(location.id, !location.isActive));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(location.isActive ? `${displayLocationName(location.name)} desactivada` : `${displayLocationName(location.name)} activada`);
    });
  }

  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-all duration-200",
        "hover:-translate-y-0.5 hover:shadow-lg focus-within:ring-2 focus-within:ring-ring/40",
        !location.isActive && "opacity-70 grayscale-[35%]",
      )}
    >
      <div className="relative">
        <PhotoCarousel photos={location.photos} kind={location.kind} name={displayLocationName(location.name)} />
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <LocationKindBadge kind={location.kind} className="bg-background/90 backdrop-blur-sm" />
          {!location.isActive && (
            <span className="rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium text-muted-foreground ring-1 ring-border backdrop-blur-sm">
              Inactiva
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="font-heading text-lg leading-tight font-semibold">
              <Link href={detailHref} className="outline-none hover:underline focus-visible:underline">
                {displayLocationName(location.name)}
              </Link>
            </h2>
            {location.address ? (
              <p className="flex items-start gap-1 text-sm text-muted-foreground">
                <MapPinIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span className="line-clamp-1">
                  {location.address}
                  {location.reference && ` · ${location.reference}`}
                </span>
              </p>
            ) : (
              <p className="text-sm text-muted-foreground/70 italic">Sin dirección</p>
            )}
          </div>
          <RowActions label={displayLocationName(location.name)} disabled={isPending}>
            <DropdownMenuLinkItem render={<Link href={detailHref} />}>
              <EyeIcon />
              Ver detalle
            </DropdownMenuLinkItem>
            <DropdownMenuItem onClick={() => editDialog.open(null)}>
              <SquarePenIcon />
              Editar
            </DropdownMenuItem>
            {sells && location.isActive && (
              <DropdownMenuLinkItem render={<Link href={`/admin/inventory/traslados/nuevo?a=${location.id}`} />}>
                <ArrowRightLeftIcon />
                Trasladar aquí
              </DropdownMenuLinkItem>
            )}
            {location.kind === "vending" && (
              <>
                <DropdownMenuSeparator />
                {location.isActive ? (
                  <DropdownMenuItem variant="destructive" onClick={() => confirmDialog.open(null)}>
                    <Trash2Icon />
                    Desactivar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onClick={toggle}>
                    <RotateCcwIcon />
                    Activar
                  </DropdownMenuItem>
                )}
              </>
            )}
          </RowActions>
        </div>

        {location.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{location.description}</p>
        )}

        <dl className="mt-auto grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-3 text-center">
          <Stat label="Unidades" value={number.format(location.stockUnits)} />
          <Stat label="Productos" value={number.format(location.stockProducts)} />
          <Stat
            label={sells ? "Último traslado" : "Recibe"}
            value={sells ? sinceLabel(location.lastTransferAt) : "Proveedores"}
          />
        </dl>

        <div className="flex gap-2">
          {directions ? (
            <Button
              variant="outline"
              className="flex-1"
              nativeButton={false}
              render={<a href={directions} target="_blank" rel="noopener noreferrer" />}
            >
              <NavigationIcon data-icon="inline-start" />
              Cómo llegar
            </Button>
          ) : (
            <Button variant="outline" className="flex-1" onClick={() => editDialog.open(null)}>
              <MapPinIcon data-icon="inline-start" />
              Agregar mapa
            </Button>
          )}
          <Button variant="secondary" nativeButton={false} render={<Link href={detailHref} />}>
            Ver detalle
          </Button>
        </div>
      </div>

      <LocationForm location={location} handle={editDialog} />
      <AlertDialog handle={confirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar {displayLocationName(location.name)}?</AlertDialogTitle>
            <AlertDialogDescription>
              {location.stockUnits > 0
                ? `Todavía tiene ${number.format(location.stockUnits)} unidades registradas: primero regrésalas a Almacén-Home o regístralas como vendidas.`
                : "Dejará de aparecer al trasladar. Su historial se conserva y puedes activarla de nuevo cuando quieras."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={toggle}>
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="truncate text-[11px] tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="truncate text-sm font-semibold tabular-nums first-letter:uppercase">{value}</dd>
    </div>
  );
}
