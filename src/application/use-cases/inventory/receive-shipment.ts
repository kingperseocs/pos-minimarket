import type { ReceptionLine } from "@/domain/entities/receiving";
import { ValidationError } from "@/domain/errors";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { receptionSchema } from "@/application/validation/receiving";
import { trustedPhoneTime } from "@/domain/services/phone-time";

// Step 1 of a receipt, by the Almacén while the supplier unloads: what
// arrived, counted, goes into stock now; prices and payment terms come with
// the invoice, typed later by the admin (registerInvoiceUseCase).
export async function receiveShipmentUseCase(
  deps: {
    receiving: ReceivingRepository;
    products: ProductRepository;
    presentations: PresentationRepository;
    audit: AuditRepository;
  },
  input: unknown,
  actorId: number,
  now = new Date(),
  // Counted on the phone app, maybe a while ago without connection.
  fromPhone?: { uuid: string; countedAt: Date },
): Promise<{ id: number; duplicate: boolean }> {
  if (fromPhone) {
    // Already entered and the answer got lost: nothing to check again, the
    // catalog may have changed since.
    const existing = await deps.receiving.findReceiptIdByUuid(fromPhone.uuid);
    if (existing !== null) return { id: existing, duplicate: true };
  }
  const data = receptionSchema.parse(input);

  if (data.supplierId === null) {
    throw new ValidationError("Elige el proveedor que trajo la mercadería");
  }

  const presentations = await deps.presentations.listAll();
  const lines: ReceptionLine[] = [];
  for (const [index, line] of data.lines.entries()) {
    const label = `Línea ${index + 1}`;
    const product = await deps.products.findById(line.productId);
    if (!product) throw new ValidationError(`${label}: el producto no existe`);

    let unitsPerPresentation = 1;
    if (line.presentationId !== null) {
      const presentation = presentations.find(
        (p) => p.id === line.presentationId && p.productId === product.id,
      );
      if (!presentation?.isActive) {
        throw new ValidationError(`${label}: presentación no válida para ${product.name}`);
      }
      unitsPerPresentation = presentation.unitsTotal;
    }
    if (product.tracksExpiry && !line.expiresAt) {
      throw new ValidationError(
        `${label}: ${product.name} vence, escribe su fecha de vencimiento`,
      );
    }
    lines.push({
      productId: product.id,
      presentationId: line.presentationId,
      quantity: line.quantity,
      receivedUnits: line.quantity * unitsPerPresentation,
      expiresAt: product.tracksExpiry ? line.expiresAt : null,
      captureSource: line.captureSource,
    });
  }

  const result = await deps.receiving.createReception({
    supplierId: data.supplierId,
    note: data.note,
    invoicePhotoUrl: data.invoicePhotoUrl,
    lines,
    actorId,
    receivedAt: fromPhone ? trustedPhoneTime(fromPhone.countedAt, now) : now,
    uuid: fromPhone?.uuid,
  });
  if (result.duplicate) return result;
  await deps.audit.record({
    type: "goods_received",
    actorId,
    payload: {
      receiptId: result.id,
      supplierId: data.supplierId,
      lines: lines.length,
      units: lines.reduce((sum, line) => sum + line.receivedUnits, 0),
      scanned: lines.filter((line) => line.captureSource === "scan").length,
      invoicePhoto: data.invoicePhotoUrl !== null,
      ...(fromPhone
        ? { client: "App móvil", deviceAt: fromPhone.countedAt.toISOString() }
        : {}),
    },
    occurredAt: now,
  });
  return result;
}
