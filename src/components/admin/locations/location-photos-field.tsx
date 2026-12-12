"use client";

import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CameraIcon,
  ImageIcon,
  Loader2Icon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MAX_LOCATION_PHOTOS } from "@/domain/entities/location";
import {
  BADGE_PHOTO_ACCEPT,
  BadgePhotoError,
  badgePhotoErrorMessage,
  badgePhotoFileName,
  prepareBadgePhoto,
} from "@/lib/badge-photo";
import { cn } from "@/lib/utils";

export type PhotoValue = { key: string; url: string };

// Same pipeline as the badge photo: HEIC, WhatsApp downloads and huge
// camera shots are re-encoded under 2 MB before uploading.
async function uploadPhoto(file: File): Promise<PhotoValue> {
  const blob = await prepareBadgePhoto(file);
  const body = new FormData();
  body.append("file", blob, badgePhotoFileName(blob));
  let response: Response;
  try {
    response = await fetch("/api/uploads/location-photo", { method: "POST", body });
  } catch {
    throw new BadgePhotoError("Sin conexión: no se pudo subir la foto. Revisa el internet e inténtalo de nuevo.");
  }
  const json = await response.json().catch(() => null);
  if (!response.ok) throw new BadgePhotoError(json?.error ?? "No se pudo subir la foto. Inténtalo de nuevo.");
  return { key: json.key, url: json.url };
}

// 3 slots: the first is the cover. Each one takes a photo with the camera or
// one from the gallery; filled ones can be replaced, moved or removed.
export function LocationPhotosField({
  value,
  onChange,
  onBusyChange,
}: {
  value: PhotoValue[];
  onChange: (next: PhotoValue[]) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  // Which slot the open file picker fills.
  const target = useRef(0);

  function pick(slot: number, from: "camera" | "gallery") {
    target.current = slot;
    (from === "camera" ? camera : gallery).current?.click();
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const slot = target.current;
    setBusySlot(slot);
    onBusyChange?.(true);
    try {
      const photo = await uploadPhoto(file);
      const next = [...value];
      if (slot < next.length) next[slot] = photo;
      else next.push(photo);
      onChange(next.slice(0, MAX_LOCATION_PHOTOS));
    } catch (error) {
      toast.error(badgePhotoErrorMessage(error));
    } finally {
      setBusySlot(null);
      onBusyChange?.(false);
    }
  }

  function move(from: number, to: number) {
    const next = [...value];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: MAX_LOCATION_PHOTOS }, (_, slot) => {
          const photo = value[slot];
          const busy = busySlot === slot;
          // Slots fill in order: only the next empty one is offered.
          const reachable = slot <= value.length;
          return (
            <div
              key={slot}
              className={cn(
                "relative flex aspect-[4/3] flex-col overflow-hidden rounded-xl border",
                photo ? "bg-muted" : "border-dashed bg-muted/30",
                !reachable && "opacity-40",
              )}
            >
              {photo ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt={`Foto ${slot + 1}`} className="size-full object-cover" />
                  {slot === 0 && (
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-medium text-white">
                      Portada
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex justify-between gap-1 bg-gradient-to-t from-black/60 to-transparent p-1.5">
                    <div className="flex gap-1">
                      <SlotButton
                        label="Mover a la izquierda"
                        disabled={slot === 0 || busySlot !== null}
                        onClick={() => move(slot, slot - 1)}
                      >
                        <ArrowLeftIcon />
                      </SlotButton>
                      <SlotButton
                        label="Mover a la derecha"
                        disabled={slot === value.length - 1 || busySlot !== null}
                        onClick={() => move(slot, slot + 1)}
                      >
                        <ArrowRightIcon />
                      </SlotButton>
                    </div>
                    <div className="flex gap-1">
                      <SlotButton label="Cambiar foto" disabled={busySlot !== null} onClick={() => pick(slot, "gallery")}>
                        <RefreshCwIcon />
                      </SlotButton>
                      <SlotButton
                        label="Quitar foto"
                        disabled={busySlot !== null}
                        onClick={() => onChange(value.filter((_, i) => i !== slot))}
                      >
                        <XIcon />
                      </SlotButton>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex size-full flex-col items-center justify-center gap-1.5 p-2 text-center">
                  <span className="text-xs text-muted-foreground">
                    {slot === 0 ? "Portada" : `Foto ${slot + 1}`}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Tomar foto ${slot + 1} con la cámara`}
                      title="Cámara"
                      disabled={!reachable || busySlot !== null}
                      onClick={() => pick(slot, "camera")}
                    >
                      <CameraIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label={`Elegir foto ${slot + 1} de la galería`}
                      title="Galería"
                      disabled={!reachable || busySlot !== null}
                      onClick={() => pick(slot, "gallery")}
                    >
                      <ImageIcon />
                    </Button>
                  </div>
                </div>
              )}
              {busy && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/70">
                  <Loader2Icon className="size-5 animate-spin text-primary" aria-label="Subiendo foto" />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Hasta {MAX_LOCATION_PHOTOS} fotos del lugar. La primera es la portada de la tarjeta.
      </p>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={handleFile} />
      <input ref={gallery} type="file" accept={BADGE_PHOTO_ACCEPT} hidden onChange={handleFile} />
    </div>
  );
}

function SlotButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 disabled:opacity-30 [&_svg]:size-3.5"
    >
      {children}
    </button>
  );
}
