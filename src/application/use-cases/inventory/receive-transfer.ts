import { receiveTransferSchema } from "@/application/validation/receiving";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { NotificationChannel } from "@/domain/repositories/notification-repository";
import type { ReceivingRepository } from "@/domain/repositories/receiving-repository";
import { staleTransfers, staleTransfersNotice } from "@/domain/services/transfer-notices";

type Deps = { receiving: ReceivingRepository; audit: AuditRepository };

// The cashier checks a transfer that arrived at the kiosk: what came enters
// the shelf (and can be sold), what's missing stays open for the admin.
// Returns the transfer as it ended up, for the Telegram notice.
export async function receiveTransferUseCase(deps: Deps, input: unknown, actorId: number) {
  const data = receiveTransferSchema.parse(input);
  await deps.receiving.receiveTransfer({ ...data, actorId });
  const transfer = await deps.receiving.findTransfer(data.transferId);
  if (transfer) {
    const missingUnits = transfer.lines.reduce(
      (sum, line) => sum + (line.units - (line.receivedUnits ?? line.units)),
      0,
    );
    await deps.audit.record({
      type: "transfer_received",
      actorId,
      payload: {
        transferId: transfer.id,
        status: transfer.status,
        lines: transfer.lines.length,
        missingUnits,
        note: data.note,
      },
      occurredAt: new Date(),
    });
  }
  return transfer;
}

// Transfers on their way to the kiosk: what the cashier has to check.
export function listIncomingTransfersUseCase(repo: ReceivingRepository) {
  return repo.listTransfers(20, { status: ["in_transit"] });
}

// For the admin's bell: transfers on their way and shortages to review.
export function listTransfersNeedingAttentionUseCase(repo: ReceivingRepository) {
  return repo.listTransfers(50, { status: ["in_transit"], openShortage: true });
}

// ⏳ The daily reminder: transfers on their way for too long. Returns how
// many were reminded (0 = nothing sent).
export async function remindStaleTransfersUseCase(
  deps: { receiving: ReceivingRepository; channel: NotificationChannel },
  now = new Date(),
) {
  if (!deps.channel.isConfigured()) return 0;
  const stale = staleTransfers(await listIncomingTransfersUseCase(deps.receiving), now);
  const text = staleTransfersNotice(stale, now);
  if (!text) return 0;
  await deps.channel.send(text, { topic: "transfers" });
  return stale.length;
}
