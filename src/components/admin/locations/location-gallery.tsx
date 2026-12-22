"use client";

import { useState } from "react";
import type { LocationKind, LocationPhoto } from "@/domain/entities/location";
import { cn } from "@/lib/utils";
import { LOCATION_KIND_ICONS } from "./location-kind";

// The detail page: one large photo and the thumbnails to switch.
export function LocationGallery({
  photos,
  kind,
  name,
}: {
  photos: LocationPhoto[];
  kind: LocationKind;
  name: string;
}) {
  const [index, setIndex] = useState(0);
  const Icon = LOCATION_KIND_ICONS[kind];
  const current = photos[index];

  if (!current) {
    return (
      <div className="flex aspect-[16/9] items-center justify-center rounded-2xl border border-dashed bg-muted/40 text-muted-foreground">
        <div className="flex flex-col items-center gap-2 text-sm">
          <Icon className="size-12 opacity-60" />
          Sin fotos todavía: agrégalas con Editar.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.url}
        alt={`${name}, foto ${index + 1} de ${photos.length}`}
        className="aspect-[16/9] w-full rounded-2xl border object-cover"
      />
      {photos.length > 1 && (
        <div className="flex gap-3">
          {photos.map((photo, i) => (
            <button
              key={photo.key}
              type="button"
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === index}
              onClick={() => setIndex(i)}
              className={cn(
                "w-24 overflow-hidden rounded-lg border-2 transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                i === index ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="aspect-[4/3] w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
