"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { LocationKind, LocationPhoto } from "@/domain/entities/location";
import { cn } from "@/lib/utils";
import { LOCATION_KIND_ICONS } from "./location-kind";

// Up to 3 photos of a point: arrows on hover, dots, swipe on touch. Without
// photos, the type icon on a soft background.
export function PhotoCarousel({
  photos,
  kind,
  name,
  className,
}: {
  photos: LocationPhoto[];
  kind: LocationKind;
  name: string;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const touchX = useRef<number | null>(null);
  const count = photos.length;
  const go = (step: number) => setIndex((i) => (i + step + count) % count);
  const Icon = LOCATION_KIND_ICONS[kind];

  if (count === 0) {
    return (
      <div
        className={cn(
          "flex aspect-[16/9] w-full items-center justify-center bg-gradient-to-br from-muted to-muted/40 text-muted-foreground/60",
          className,
        )}
      >
        <Icon className="size-12" aria-hidden />
      </div>
    );
  }

  return (
    <div
      className={cn("group/carousel relative aspect-[16/9] w-full overflow-hidden bg-muted", className)}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <div
        className="flex h-full transition-transform duration-300 ease-out"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {photos.map((photo, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photo.key}
            src={photo.url}
            alt={`${name}, foto ${i + 1} de ${count}`}
            className="size-full shrink-0 object-cover"
            loading={i === 0 ? "eager" : "lazy"}
            draggable={false}
          />
        ))}
      </div>
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Foto anterior"
            onClick={() => go(-1)}
            className="absolute top-1/2 left-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100"
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Foto siguiente"
            onClick={() => go(1)}
            className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100"
          >
            <ChevronRightIcon className="size-4" />
          </button>
          <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
            {photos.map((photo, i) => (
              <button
                key={photo.key}
                type="button"
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
                className={cn(
                  "h-1.5 rounded-full bg-white/70 transition-all",
                  i === index ? "w-5 bg-white" : "w-1.5",
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
