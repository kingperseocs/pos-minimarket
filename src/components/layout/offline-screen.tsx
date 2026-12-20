"use client";

import { RotateCcwIcon, WifiOffIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export function OfflineScreen() {
  // Back online: open the screen that was asked for, without a tap.
  useEffect(() => {
    const retry = () => window.location.reload();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-5 px-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
        <WifiOffIcon className="size-8" aria-hidden />
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-xl font-semibold">Sin conexión a internet</h1>
        <p className="text-sm text-muted-foreground">
          Esta pantalla todavía no se abrió en este equipo, así que necesita internet la primera vez.
        </p>
        <p className="text-sm text-muted-foreground">
          Las pantallas que ya usaste siguen abriendo, y lo que estabas llenando sigue guardado. Se abrirá sola
          cuando vuelva la señal.
        </p>
      </div>
      <Button size="lg" onClick={() => window.location.reload()}>
        <RotateCcwIcon data-icon="inline-start" />
        Reintentar
      </Button>
    </main>
  );
}
