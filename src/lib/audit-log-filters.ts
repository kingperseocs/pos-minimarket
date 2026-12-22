// Filters of the audit log (?q, ?modulo, ?accion, ?pagina, ?por, plus the
// page's ?from/?to). The page and its Excel read the same ones, so the file
// has exactly the events on screen (all pages).

import type { AuditEventType } from "@/domain/entities/audit";
import { parseDateRange } from "@/lib/date-range";
import {
  type AuditModule,
  auditEventTypesMatching,
  auditEventTypesOf,
  isAuditEventType,
  isAuditModule,
} from "@/lib/audit-log";

export const AUDIT_PAGE_SIZES = [10, 25, 50, 100] as const;

export interface AuditLogFilters {
  from: string;
  to: string;
  search?: string;
  module?: AuditModule;
  action?: AuditEventType;
  page: number;
  pageSize: number;
}

export function parseAuditLogFilters(params: Record<string, unknown>, today: string): AuditLogFilters {
  const { from, to } = parseDateRange(params, today);
  const search = typeof params.q === "string" && params.q.trim() ? params.q.trim().slice(0, 100) : undefined;
  const auditModule = isAuditModule(params.modulo) ? params.modulo : undefined;
  // An action outside the chosen module would show nothing: dropped.
  const action =
    isAuditEventType(params.accion) && (!auditModule || auditEventTypesOf(auditModule).includes(params.accion))
      ? params.accion
      : undefined;
  const size = Number(params.por);
  const pageSize = (AUDIT_PAGE_SIZES as readonly number[]).includes(size) ? size : AUDIT_PAGE_SIZES[0];
  const page = Math.max(1, Math.floor(Number(params.pagina)) || 1);
  return { from, to, search, module: auditModule, action, page, pageSize };
}

// Any filter beyond the date range (the range belongs to the whole page).
export function hasAuditLogFilters(filters: AuditLogFilters) {
  return Boolean(filters.search || filters.module || filters.action);
}

// The repository's query: which types, and which types the text names.
export function auditLogQuery(filters: AuditLogFilters) {
  const types = filters.action ? [filters.action] : filters.module ? auditEventTypesOf(filters.module) : undefined;
  return {
    types,
    search: filters.search,
    searchTypes: filters.search ? auditEventTypesMatching(filters.search) : [],
  };
}
