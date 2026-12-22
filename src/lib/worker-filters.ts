// Filters of the airport workers table (?q, ?empresa, ?status). ?status keeps
// its old name so links from before the filters (the old tabs) still work.

import type { WorkerStatus } from "@/domain/entities/worker";
import { matchesQuery, paramText } from "./table-filters";

// "pending" is not offered: registrations are active at once.
export const WORKER_FILTER_STATUSES: WorkerStatus[] = ["active", "suspended", "rejected"];

export interface WorkerFilters {
  // Full name or DNI.
  q: string;
  company: string;
  status: WorkerStatus | null;
}

export function parseWorkerFilters(params: Record<string, unknown>): WorkerFilters {
  const status = paramText(params.status);
  return {
    q: paramText(params.q),
    company: paramText(params.empresa),
    status: WORKER_FILTER_STATUSES.find((s) => s === status) ?? null,
  };
}

export function isFilteringWorkers(filters: WorkerFilters): boolean {
  return filters.q !== "" || filters.company !== "" || filters.status !== null;
}

export function filterWorkers<T extends { fullName: string; dni: string; company: string; status: WorkerStatus }>(
  workers: T[],
  filters: WorkerFilters,
): T[] {
  return workers.filter(
    (w) =>
      matchesQuery(filters.q, w.fullName, w.dni) &&
      matchesQuery(filters.company, w.company) &&
      (filters.status === null || w.status === filters.status),
  );
}
