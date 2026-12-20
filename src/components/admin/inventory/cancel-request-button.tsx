"use client";

import { XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cancelTransferRequest } from "@/actions/inventory";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { safeAction } from "@/lib/safe-action";

// The admin withdraws a request nobody dispatched yet: a red button, and a
// "¿Seguro?" before doing it.
export function CancelRequestButton({ id }: { id: number }) {
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  function cancel() {
    setOpen(false);
    startTransition(async () => {
      const result = await safeAction(() => cancelTransferRequest(id));
      if (result.ok) toast.success(`Pedido #${id} cancelado`);
      else toast.error(result.error);
    });
  }

  return (
    <>
      <Button size="sm" variant="destructive" disabled={isPending} onClick={() => setOpen(true)}>
        <XIcon data-icon="inline-start" />
        {isPending ? "Cancelando..." : "Cancelar"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar el pedido #{id}?</AlertDialogTitle>
            <AlertDialogDescription>
              Almacén-Home ya no lo preparará. Le llega el aviso por Telegram.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, mantenerlo</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={cancel}>
              Sí, cancelar pedido
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
