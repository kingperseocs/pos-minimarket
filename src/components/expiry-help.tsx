"use client";

import { InfoHint } from "@/components/info-hint";

// The (i) next to "Por vencer": what a lot is and what to do with it.
export function ExpiryHelp() {
  return (
    <InfoHint title="¿Qué hago con los lotes por vencer?" label="Qué hacer con los lotes por vencer">
      <p>
        Un <span className="font-medium text-foreground">lote</span> son las unidades de un producto
        que vencen el mismo día. El aviso sale según los días de aviso de su categoría (30 por
        defecto).
      </p>
      <p>
        <span className="font-medium text-red-700 dark:text-red-300">Vencido:</span> no se vende.
        Retíralo del anaquel, sepáralo y avisa al administrador para devolverlo al proveedor o darlo
        de baja.
      </p>
      <p>
        <span className="font-medium text-amber-700 dark:text-amber-300">Por vencer:</span> ponlo
        adelante para que salga primero, trasládalo a Corpac-Hco u ofértalo.
      </p>
      <p>El aviso desaparece solo cuando esas unidades se venden, se trasladan o se ajustan en un conteo.</p>
    </InfoHint>
  );
}
