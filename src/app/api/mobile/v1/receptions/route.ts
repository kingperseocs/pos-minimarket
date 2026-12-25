import { z } from "zod";
import { notifyReceptionLater, revalidateStockViews } from "@/actions/stock-effects";
import { receiveShipmentUseCase } from "@/application/use-cases/inventory/receive-shipment";
import {
  auditRepository,
  presentationRepository,
  productRepository,
  receivingRepository,
} from "@/infrastructure/repositories";
import { mobileError, mobileJson, mobileRejection, withMobileUser } from "../http";

const envelope = z.object({
  // Identifies this reception on the phone: sent again, it isn't entered twice.
  uuid: z.uuid("Falta el identificador de la entrada"),
  countedAt: z.iso.datetime("Falta la hora de la entrada"),
  // Checked by the use case, the same as the web's.
  reception: z.unknown(),
});

// What a supplier brought, counted with the phone.
export function POST(request: Request) {
  return withMobileUser(request, async (user) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return mobileError(400, "invalid_request", "No se entendió la entrada enviada.");
    }
    try {
      const { uuid, countedAt, reception } = envelope.parse(body);
      const result = await receiveShipmentUseCase(
        {
          receiving: receivingRepository,
          products: productRepository,
          presentations: presentationRepository,
          audit: auditRepository,
        },
        reception,
        user.id,
        new Date(),
        { uuid, countedAt: new Date(countedAt) },
      );
      if (!result.duplicate) {
        revalidateStockViews();
        notifyReceptionLater(result.id);
      }
      return mobileJson({ id: result.id });
    } catch (error) {
      return mobileRejection(error);
    }
  });
}
