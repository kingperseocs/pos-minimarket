import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  checkExpiryNotifications,
  checkStockNotifications,
  sendDailySummary,
} from "@/application/use-cases/notifications/check-notifications";
import { notificationDeps } from "@/infrastructure/notifications";

export const maxDuration = 60;

// Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Every day at 8:00 (Lima): lots that entered their warning window or
// expired, the stock as a safety net, and the summary of what is pending.
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const lots = await checkExpiryNotifications(notificationDeps);
    const stock = await checkStockNotifications(notificationDeps);
    const summary = await sendDailySummary(notificationDeps);
    return NextResponse.json({ lots, stock, summary });
  } catch (error) {
    console.error("Daily alerts failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Daily alerts failed" }, { status: 500 });
  }
}
