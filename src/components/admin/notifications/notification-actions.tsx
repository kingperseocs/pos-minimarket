"use client";

import { RefreshCwIcon, SendIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { runNotificationChecks, sendTestNotification } from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import { safeAction } from "@/lib/safe-action";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// "Enviar mensaje de prueba" and "Revisar ahora", for when you don't want to
// wait for a sale or 8 am.
export function NotificationActions({ disabled }: { disabled: boolean }) {
  const [testing, startTest] = useTransition();
  const [checking, startCheck] = useTransition();

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        disabled={disabled || testing}
        onClick={() =>
          startTest(async () => {
            const result = await safeAction(() => sendTestNotification());
            if (result.ok) toast.success("Mensaje de prueba enviado. Revisa el grupo de Telegram.");
            else toast.error(result.error);
          })
        }
      >
        <SendIcon data-icon="inline-start" />
        {testing ? "Enviando..." : "Enviar mensaje de prueba"}
      </Button>
      <Button
        disabled={disabled || checking}
        onClick={() =>
          startCheck(async () => {
            const result = await safeAction(() => runNotificationChecks());
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            const sent = result.data.lots + result.data.stock;
            if (sent === 0) toast.info("No hay avisos nuevos: todo lo pendiente ya se había avisado.");
            else toast.success(`Enviados ${plural(sent, "aviso nuevo", "avisos nuevos")} a Telegram.`);
          })
        }
      >
        <RefreshCwIcon data-icon="inline-start" />
        {checking ? "Revisando..." : "Revisar ahora"}
      </Button>
    </div>
  );
}
