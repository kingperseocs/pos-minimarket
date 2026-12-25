import { revalidatePath } from "next/cache";
import { receptionNotice } from "@/domain/services/reception-notices";
import { notifyStockChangesLater, sendNoticeLater } from "@/infrastructure/notifications";
import { broadcastChangeLater } from "@/infrastructure/realtime/broadcast";
import { receivingRepository } from "@/infrastructure/repositories";
import { INVENTORY_TOPIC } from "@/lib/realtime-topics";

// What follows a stock change, whether it came from the web or the phone app.

// Stock moved: inventory, products (stock and average cost), the till's
// catalog and the dashboard steps all change, and Telegram hears about what
// started running out.
export function revalidateStockViews() {
  revalidatePath("/admin", "layout");
  revalidatePath("/almacen", "layout");
  revalidatePath("/pos");
  notifyStockChangesLater();
  // Screens open on other devices (the admin's laptop) refresh in ~1 s.
  broadcastChangeLater(INVENTORY_TOPIC);
}

// 📦 what arrived, to the group's Recepciones topic.
export function notifyReceptionLater(receiptId: number) {
  sendNoticeLater("receptions", async () => {
    const receipt = await receivingRepository.findReceiptForInvoice(receiptId);
    return receipt ? receptionNotice(receipt) : null;
  });
}
