import { z } from "zod";
import { ValidationError } from "@/domain/errors";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { idSchema } from "@/application/validation/id";
import { isInvoicePhotoUrl } from "./upload-invoice-photo";

const schema = z.object({
  receiptId: idSchema,
  invoicePhotoUrl: z.string().trim().refine(isInvoicePhotoUrl, "Foto de factura inválida"),
});

// The supplier's invoice arrived after the goods: its photo is added (or
// replaced) on the reception, by the Almacén or the admin, while the
// invoice is still to be registered.
export async function attachInvoicePhotoUseCase(
  deps: { receiving: Pick<ReceivingRepository, "setInvoicePhoto"> },
  input: unknown,
) {
  const data = schema.parse(input);
  const updated = await deps.receiving.setInvoicePhoto(data.receiptId, data.invoicePhotoUrl);
  if (!updated) {
    throw new ValidationError(
      `El ingreso #${data.receiptId} no existe o su factura ya fue registrada`,
    );
  }
}
