import type { AuditEventType } from "@/domain/entities/audit";
import { STORE_TIME_ZONE } from "@/domain/value-objects/store-time";

const dateTimeFormat = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: STORE_TIME_ZONE,
});

export const auditDateTime = (date: Date) => dateTimeFormat.format(date);

const WARN = "bg-amber-500/10 text-amber-700 dark:text-amber-400";
const DANGER = "bg-destructive/10 text-destructive";
const MUTED = "bg-muted text-muted-foreground";
const OK = "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";

// The colour of each action: red for what may be abuse, amber for what is
// worth a look, green for routine good news.
const EVENT_TONES: Partial<Record<AuditEventType, string>> = {
  user_login: OK,
  user_login_failed: DANGER,
  user_logout: MUTED,
  worker_pin_failed: DANGER,
  worker_pin_reset_requested: WARN,
  worker_statement_failed: WARN,
  worker_birth_date_updated: WARN,
  worker_approved: OK,
  worker_rejected: MUTED,
  worker_suspended: DANGER,
  sold_without_stock: WARN,
  sold_expired: DANGER,
  worker_discount_line_changed: WARN,
  stock_adjusted: WARN,
  attendance_added: WARN,
  attendance_correction_requested: WARN,
  attendance_correction_rejected: MUTED,
  work_schedule_changed: WARN,
  work_shift_updated: WARN,
  work_shift_deleted: WARN,
  shift_opened_off_schedule: WARN,
  clock_out_with_open_till: DANGER,
  attendance_clock_in_blocked: DANGER,
  attendance_clock_in_outside_window: DANGER,
  receipt_unpaid: WARN,
};

export const eventTone = (type: AuditEventType) => EVENT_TONES[type] ?? "";
