"use client";

import { CameraIcon, FileImageIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { attachInvoicePhoto } from "@/actions/inventory";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InvoicePhotoField } from "./invoice-photo-field";
import { safeAction } from "@/lib/safe-action";

// Saves the photo as soon as it is uploaded: there is no form around it.
function useAttach(receiptId: number, onSaved?: () => void) {
  const router = useRouter();
  const [isSaving, startTransition] = useTransition();
  function save(url: string | null) {
    if (!url) return;
    startTransition(async () => {
      const result = await safeAction(() => attachInvoicePhoto({ receiptId, invoicePhotoUrl: url }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Foto de la factura guardada");
      onSaved?.();
      router.refresh();
    });
  }
  return { save, isSaving };
}

// In the admin's "Registrar factura": add or replace the photo right there.
export function InvoicePhotoAttach({
  receiptId,
  photoUrl,
}: {
  receiptId: number;
  photoUrl: string | null;
}) {
  const { save, isSaving } = useAttach(receiptId);
  return (
    <div aria-busy={isSaving} className="rounded-xl border bg-muted/30 p-4">
      <InvoicePhotoField
        id={`invoice-photo-${receiptId}`}
        value={photoUrl}
        onChange={save}
        allowRemove={false}
        hint="Guardada en el ingreso."
      />
    </div>
  );
}

// In the Almacén's "Recepciones de hoy": the invoice came later (by hand or
// by WhatsApp), so its photo is added to the reception already saved.
export function InvoicePhotoAttachButton({
  receiptId,
  supplierName,
  photoUrl,
}: {
  receiptId: number;
  supplierName: string;
  photoUrl: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { save, isSaving } = useAttach(receiptId, () => setOpen(false));
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
        {photoUrl ? <FileImageIcon data-icon="inline-start" /> : <CameraIcon data-icon="inline-start" />}
        {photoUrl ? "Ver o cambiar foto" : "Subir foto de factura"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Factura de {supplierName}</DialogTitle>
            <DialogDescription>
              Toma la foto de la factura o súbela si te la mandaron por WhatsApp. El administrador la
              usará para registrarla.
            </DialogDescription>
          </DialogHeader>
          <div aria-busy={isSaving}>
            <InvoicePhotoField
              id={`invoice-photo-${receiptId}`}
              value={photoUrl}
              onChange={save}
              allowRemove={false}
              hint="Ya está guardada en esta recepción."
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
