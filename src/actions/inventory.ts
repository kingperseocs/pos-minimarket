"use server";

import { revalidatePath } from "next/cache";
import { attachInvoicePhotoUseCase } from "@/application/use-cases/inventory/attach-invoice-photo";
import { countStockUseCase } from "@/application/use-cases/inventory/count-stock";
import {
  reviewCountUseCase,
  submitDailyCountUseCase,
} from "@/application/use-cases/inventory/daily-count";
import { resolveDiscrepancyUseCase } from "@/application/use-cases/inventory/discrepancies";
import {
  markReceiptPaidUseCase,
  markReceiptUnpaidUseCase,
} from "@/application/use-cases/inventory/receipt-payment";
import { receiveGoodsUseCase } from "@/application/use-cases/inventory/receive-goods";
import { receiveShipmentUseCase } from "@/application/use-cases/inventory/receive-shipment";
import { registerInvoiceUseCase } from "@/application/use-cases/inventory/register-invoice";
import {
  listIncomingTransfersUseCase,
  receiveTransferUseCase,
} from "@/application/use-cases/inventory/receive-transfer";
import {
  cancelTransferRequestUseCase,
  createTransferRequestUseCase,
  resolveTransferShortageUseCase,
} from "@/application/use-cases/inventory/transfer-requests";
import { transferStockUseCase } from "@/application/use-cases/inventory/transfer-stock";
import { idSchema } from "@/application/validation/id";
import {
  transferDispatchedNotice,
  transferReceivedNotice,
  transferRequestCancelledNotice,
  transferRequestedNotice,
  transferShortageResolvedNotice,
} from "@/domain/services/transfer-notices";
import { can } from "@/domain/entities/user";
import { requirePermission } from "@/infrastructure/auth/guards";
import { receptionGapsNotice, receptionNotice } from "@/domain/services/reception-notices";
import { notifyStockChangesLater, sendNoticeLater } from "@/infrastructure/notifications";
import { broadcastChangeLater } from "@/infrastructure/realtime/broadcast";
import { INVENTORY_TOPIC, TRANSFERS_TOPIC } from "@/lib/realtime-topics";
import {
  auditRepository,
  dailyCountRepository,
  inventoryRepository,
  presentationRepository,
  productRepository,
  receivingRepository,
  supplierRepository,
} from "@/infrastructure/repositories";
import { runAction, runDataAction } from "./action-result";

// Counting/adjusting is the admin's; receiving and transfers are open to
// the warehouse keeper too (the admin has every permission).
async function requireAdmin() {
  return (await requirePermission("manage")).id;
}

async function requireStock() {
  return (await requirePermission("stock")).id;
}

export async function countStock(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireAdmin();
    const result = await countStockUseCase(
      { inventory: inventoryRepository, products: productRepository },
      input,
      actorId,
    );

    revalidatePath("/admin", "layout");
    revalidatePath("/pos");
    notifyStockChangesLater();
    return result;
  });
}

// Stock moved: inventory, products (stock and average cost), the till's
// catalog and the dashboard steps all change, and Telegram hears about what
// started running out.
function revalidateStockViews() {
  revalidatePath("/admin", "layout");
  revalidatePath("/almacen", "layout");
  revalidatePath("/pos");
  notifyStockChangesLater();
  // Screens open on other devices (the admin's laptop) refresh in ~1 s.
  broadcastChangeLater(INVENTORY_TOPIC);
}

// The admin's one-step receipt: what arrived and its invoice together.
export async function receiveGoods(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireAdmin();
    const result = await receiveGoodsUseCase(
      {
        receiving: receivingRepository,
        products: productRepository,
        presentations: presentationRepository,
        suppliers: supplierRepository,
        audit: auditRepository,
      },
      input,
      actorId,
    );
    revalidateStockViews();
    revalidatePath("/admin/audit");
    notifyReceptionLater(result.id);
    return result;
  });
}

// 📦 what arrived, to the group's Recepciones topic.
function notifyReceptionLater(receiptId: number) {
  sendNoticeLater("receptions", async () => {
    const receipt = await receivingRepository.findReceiptForInvoice(receiptId);
    return receipt ? receptionNotice(receipt) : null;
  });
}

// Step 1, by the Almacén: what arrived, counted, without prices.
export async function receiveShipment(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireStock();
    const result = await receiveShipmentUseCase(
      {
        receiving: receivingRepository,
        products: productRepository,
        presentations: presentationRepository,
        audit: auditRepository,
      },
      input,
      actorId,
    );
    revalidateStockViews();
    notifyReceptionLater(result.id);
    return result;
  });
}

// The invoice came after the goods: its photo, by the Almacén or the admin.
export async function attachInvoicePhoto(input: unknown) {
  return runAction(async () => {
    await requireStock();
    await attachInvoicePhotoUseCase({ receiving: receivingRepository }, input);
    revalidatePath("/almacen");
    revalidatePath("/admin/inventory", "layout");
  });
}

// Step 2, by the admin: the supplier's invoice over a reception.
export async function registerInvoice(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireAdmin();
    const result = await registerInvoiceUseCase(
      {
        receiving: receivingRepository,
        products: productRepository,
        presentations: presentationRepository,
        suppliers: supplierRepository,
        audit: auditRepository,
      },
      input,
      actorId,
    );
    revalidateStockViews();
    revalidatePath("/admin/audit");
    // ❗ The invoice doesn't match what was counted: the group hears it.
    if (result.gapLines.length > 0) {
      sendNoticeLater("receptions", async () => {
        const [receipt, products] = await Promise.all([
          receivingRepository.findReceiptForInvoice(result.id),
          Promise.all(result.gapLines.map((gap) => productRepository.findById(gap.productId))),
        ]);
        return receptionGapsNotice({
          receiptId: result.id,
          supplierName: receipt?.supplierName ?? null,
          gaps: result.gapLines.map((gap, i) => ({
            productName: products[i]?.name ?? `Producto ${gap.productId}`,
            units: gap.units,
          })),
        });
      });
    }
    return result;
  });
}

export async function transferStock(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireStock();
    const result = await transferStockUseCase(
      {
        receiving: receivingRepository,
        inventory: inventoryRepository,
        presentations: presentationRepository,
        audit: auditRepository,
      },
      input,
      actorId,
    );
    broadcastChangeLater(TRANSFERS_TOPIC);
    revalidateStockViews();
    revalidatePath("/admin/audit");
    // 🚚 on its way (or 📦 delivered to a machine): the admin and the till hear it.
    sendNoticeLater("transfers", async () => {
      const [transfer, requests] = await Promise.all([
        receivingRepository.findTransfer(result.id),
        receivingRepository.findRequestsOfTransfer(result.id),
      ]);
      return transfer ? transferDispatchedNotice(transfer, requests) : null;
    });
    return result;
  });
}

const transferDeps = { receiving: receivingRepository, audit: auditRepository };

// 🧾 The admin closes a shortage of a transfer: lost, found or back home.
export async function resolveTransferShortage(input: unknown) {
  return runAction(async () => {
    const actor = await requirePermission("manage");
    const result = await resolveTransferShortageUseCase(transferDeps, input, actor.id);
    broadcastChangeLater(TRANSFERS_TOPIC);
    revalidateStockViews();
    revalidatePath("/admin/audit");
    sendNoticeLater("transfers", async () =>
      transferShortageResolvedNotice({ ...result, byName: actor.name ?? null }),
    );
  });
}

// Admin or cashier (the till asks for the kiosk only).
async function requireRequester() {
  const user = await requirePermission("sell");
  return { id: user.id, isAdmin: can(user.role, "manage") };
}

// 📝 The admin or the cashier asks the Almacén for what a point of sale needs.
export async function createTransferRequest(input: unknown) {
  return runDataAction(async () => {
    const actor = await requireRequester();
    const request = await createTransferRequestUseCase(
      { ...transferDeps, inventory: inventoryRepository, presentations: presentationRepository },
      input,
      actor,
    );
    broadcastChangeLater(TRANSFERS_TOPIC);
    revalidatePath("/admin", "layout");
    revalidatePath("/almacen", "layout");
    revalidatePath("/pos", "layout");
    if (request) sendNoticeLater("transfers", async () => transferRequestedNotice(request));
    return { id: request?.id ?? 0 };
  });
}

export async function cancelTransferRequest(id: unknown) {
  return runAction(async () => {
    const actor = await requireRequester();
    const request = await cancelTransferRequestUseCase(transferDeps, idSchema.parse(id), actor);
    broadcastChangeLater(TRANSFERS_TOPIC);
    revalidatePath("/admin", "layout");
    revalidatePath("/almacen", "layout");
    revalidatePath("/pos", "layout");
    if (request) sendNoticeLater("transfers", async () => transferRequestCancelledNotice(request));
  });
}

// The cashier checks what arrived at the kiosk: ✅ all good / ⚠️ shortages,
// straight to the admin on Telegram.
export async function receiveTransfer(input: unknown) {
  return runAction(async () => {
    const actorId = (await requirePermission("sell")).id;
    const transfer = await receiveTransferUseCase(transferDeps, input, actorId);
    broadcastChangeLater(TRANSFERS_TOPIC);
    revalidateStockViews();
    // With shortages it sounds: someone has to look at it.
    if (transfer) {
      sendNoticeLater("transfers", async () => ({
        html: transferReceivedNotice(transfer),
        silent: transfer.status === "received",
      }));
    }
  });
}

// Polled by the till: transfers waiting to be checked.
export async function listIncomingTransfers() {
  return runDataAction(async () => {
    await requirePermission("sell");
    return listIncomingTransfersUseCase(receivingRepository);
  });
}

export async function resolveDiscrepancy(input: unknown) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await resolveDiscrepancyUseCase(receivingRepository, input, actorId);
    revalidateStockViews();
  });
}

export async function submitDailyCount(input: unknown) {
  return runDataAction(async () => {
    const actorId = await requireStock();
    const result = await submitDailyCountUseCase(
      {
        counts: dailyCountRepository,
        products: productRepository,
        inventory: inventoryRepository,
      },
      input,
      actorId,
    );
    revalidateStockViews();
    return result;
  });
}

export async function reviewCount(input: unknown) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await reviewCountUseCase(dailyCountRepository, input, actorId);
    revalidateStockViews();
  });
}

// The supplier's invoice of a receipt was paid / back to unpaid (admin
// only, audited).
export async function markReceiptPaid(input: unknown) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await markReceiptPaidUseCase(
      { receiving: receivingRepository, audit: auditRepository },
      input,
      actorId,
    );
    revalidatePath("/admin/inventory/ingresos");
    revalidatePath("/admin/audit");
  });
}

export async function markReceiptUnpaid(receiptId: number) {
  return runAction(async () => {
    const actorId = await requireAdmin();
    await markReceiptUnpaidUseCase(
      { receiving: receivingRepository, audit: auditRepository },
      receiptId,
      actorId,
    );
    revalidatePath("/admin/inventory/ingresos");
    revalidatePath("/admin/audit");
  });
}
