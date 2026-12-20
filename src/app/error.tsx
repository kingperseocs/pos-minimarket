"use client";

import { RotateCcwIcon, WifiOffIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

const subscribe = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

// The last resort when a screen fails: in Spanish, inside the app, with a
// way back. Drafts live on the device, so nothing typed is lost.
export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  useEffect(() => {
    console.error(error);
  }, [error]);
  const Icon = online ? TriangleAlertIcon : WifiOffIcon;
  return (
    <div className="mx-auto flex min-h-[60dvh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
        <Icon className="size-7" aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-lg font-semibold">
          {online ? "Algo salió mal en esta pantalla" : "Sin conexión a internet"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {online
            ? "Inténtalo de nuevo. Lo que estabas llenando sigue guardado en este equipo."
            : "Lo que estabas llenando sigue guardado en este equipo. Cuando vuelva la señal, toca Reintentar."}
        </p>
      </div>
      <Button size="lg" onClick={() => retry()}>
        <RotateCcwIcon data-icon="inline-start" />
        Reintentar
      </Button>
    </div>
  );
}
