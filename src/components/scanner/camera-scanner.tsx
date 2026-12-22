"use client";

import { CameraIcon, FlashlightIcon, FlashlightOffIcon, Loader2Icon, XIcon } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { useCameraScanner, type CameraStatus } from "@/hooks/use-camera-scanner";
import { primeScanFeedback } from "@/lib/scan-feedback";
import { cn } from "@/lib/utils";

const STATUS_MESSAGES: Partial<Record<CameraStatus, string>> = {
  denied:
    "La cámara está bloqueada. Toca el candado junto a la dirección ▸ Permisos ▸ Cámara ▸ Permitir, y vuelve a abrirla.",
  "no-camera": "No se encontró una cámara en este equipo.",
  error: "No se pudo abrir la cámara. Ciérrala y vuelve a intentarlo.",
};

// The live viewfinder inside the screen (not full screen): point the back
// camera at the barcode and every new code is handed over, as if typed.
// Stays open for the next pack until "Cerrar".
export function CameraScanner({
  onScan,
  onClose,
  className,
}: {
  onScan: (code: string) => void;
  onClose: () => void;
  className?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const { status, torchAvailable, torchOn, toggleTorch } = useCameraScanner({
    active: true,
    videoRef,
    onCode: onScan,
  });
  const message = STATUS_MESSAGES[status];

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border bg-black text-white shadow-sm",
        className,
      )}
    >
      <video
        ref={videoRef}
        muted
        playsInline
        aria-label="Vista de la cámara"
        className={cn(
          "block h-44 w-full object-cover sm:h-56",
          status !== "running" && "invisible",
        )}
      />

      {status === "running" && (
        // Where to put the barcode: a wide band across the middle.
        <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="relative h-20 w-4/5 max-w-sm rounded-lg border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)] sm:h-24">
            <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-red-500/90" />
          </div>
        </div>
      )}

      {status === "starting" && (
        <div className="absolute inset-0 flex items-center justify-center gap-2 text-sm">
          <Loader2Icon className="size-5 animate-spin" aria-hidden />
          Abriendo cámara…
        </div>
      )}

      {message && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm">
          <p className="max-w-sm">{message}</p>
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-gradient-to-b from-black/60 to-transparent p-2">
        <span className="flex items-center gap-1.5 rounded-md bg-black/40 px-2 py-1 text-xs font-medium">
          <CameraIcon className="size-3.5" aria-hidden />
          Apunta al código de barras
        </span>
        <div className="flex gap-2">
          {torchAvailable && status === "running" && (
            <Button
              type="button"
              size="icon-lg"
              variant="secondary"
              aria-label={torchOn ? "Apagar linterna" : "Encender linterna"}
              aria-pressed={torchOn}
              onClick={() => void toggleTorch()}
              className={cn(torchOn && "bg-amber-300 text-black hover:bg-amber-200")}
            >
              {torchOn ? <FlashlightOffIcon /> : <FlashlightIcon />}
            </Button>
          )}
          <Button
            type="button"
            size="lg"
            variant="secondary"
            onClick={onClose}
          >
            <XIcon data-icon="inline-start" />
            Cerrar
          </Button>
        </div>
      </div>
    </div>
  );
}

// "Escanear con cámara": shown only where the device can (Android Chrome).
export function CameraButton({
  open,
  onToggle,
  compact = false,
  className,
}: {
  open: boolean;
  onToggle: () => void;
  // On a phone, only a round camera next to the search.
  compact?: boolean;
  className?: string;
}) {
  return (
    <Button
      type="button"
      size="lg"
      variant={open ? "secondary" : "default"}
      aria-pressed={open}
      onClick={() => {
        // The tap that opens the camera also unlocks the beep on mobile.
        primeScanFeedback();
        onToggle();
      }}
      aria-label={open ? "Cerrar cámara" : "Escanear con cámara"}
      className={cn("h-10 px-3", compact && "max-md:size-11 max-md:rounded-full max-md:p-0", className)}
    >
      <CameraIcon data-icon={compact ? undefined : "inline-start"} className={cn(compact && "max-md:size-5")} />
      <span className={cn(compact && "max-md:hidden")}>
        {open ? "Cámara abierta" : "Escanear con cámara"}
      </span>
    </Button>
  );
}
