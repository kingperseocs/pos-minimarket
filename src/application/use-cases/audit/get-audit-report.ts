import type { AuditEventType } from "@/domain/entities/audit";
import type { AuditRepository } from "@/domain/repositories/audit-repository";

export async function getAuditReportUseCase(repo: AuditRepository, from: Date, to: Date) {
  const [cashiers, flagged] = await Promise.all([
    repo.cashierSummary(from, to),
    repo.flaggedSales(from, to),
  ]);
  return { cashiers, flagged };
}

// One page of the "Registro de actividad"; a page past the end (filters
// narrowed the list) falls back to the last one.
export async function getAuditLogPageUseCase(
  repo: AuditRepository,
  filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    search?: string;
    searchTypes?: AuditEventType[];
    page: number;
    pageSize: number;
  },
) {
  const query = { ...filter, limit: filter.pageSize };
  let page = filter.page;
  let result = await repo.pageEvents({ ...query, offset: (page - 1) * filter.pageSize });
  if (result.rows.length === 0 && result.total > 0 && page > 1) {
    page = Math.ceil(result.total / filter.pageSize);
    result = await repo.pageEvents({ ...query, offset: (page - 1) * filter.pageSize });
  }
  return { ...result, page };
}
