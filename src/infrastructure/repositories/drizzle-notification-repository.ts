import { inArray, like, sql } from "drizzle-orm";
import type { NotificationRepository } from "@/domain/repositories/notification-repository";
import type { NoticeState } from "@/domain/services/notifications";
import { db } from "@/infrastructure/db/client";
import { notificationsSent } from "@/infrastructure/db/schema";

export class DrizzleNotificationRepository implements NotificationRepository {
  async listSent(prefix: "stock:" | "lot:") {
    const rows = await db
      .select({ key: notificationsSent.key, state: notificationsSent.state })
      .from(notificationsSent)
      .where(like(notificationsSent.key, `${prefix}%`));
    return new Map(rows.map((r) => [r.key, r.state as NoticeState]));
  }

  async save(entries: { key: string; state: NoticeState }[]) {
    if (entries.length === 0) return;
    await db
      .insert(notificationsSent)
      .values(entries.map((e) => ({ key: e.key, state: e.state })))
      .onConflictDoUpdate({
        target: notificationsSent.key,
        set: { state: sql`excluded.state`, sentAt: sql`now()` },
      });
  }

  async remove(keys: string[]) {
    if (keys.length === 0) return;
    await db.delete(notificationsSent).where(inArray(notificationsSent.key, keys));
  }
}
