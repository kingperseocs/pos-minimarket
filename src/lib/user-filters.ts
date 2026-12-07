// Filters of the users table (?q, ?rol, ?estado). The page and the Excel
// export use the same ones, so the file has exactly the rows on screen.

import { USER_ROLES, type User, type UserRole } from "@/domain/entities/user";
import { matchesQuery, matchesStatus, paramText, parseStatus, type StatusFilter } from "./table-filters";

export interface UserFilters {
  q: string;
  role: UserRole | null;
  status: StatusFilter | null;
}

// ?rol=admin / cashier / warehouse; anything else is "all".
function parseRole(param: unknown): UserRole | null {
  const value = paramText(param);
  return USER_ROLES.find((role) => role === value) ?? null;
}

export function parseUserFilters(params: Record<string, unknown>): UserFilters {
  return { q: paramText(params.q), role: parseRole(params.rol), status: parseStatus(params.estado) };
}

export function isFilteringUsers(filters: UserFilters): boolean {
  return filters.q !== "" || filters.role !== null || filters.status !== null;
}

export function filterUsers<T extends User>(users: T[], filters: UserFilters): T[] {
  return users.filter(
    (u) =>
      matchesQuery(filters.q, u.name, u.username) &&
      (filters.role === null || u.role === filters.role) &&
      matchesStatus(filters.status, u.isActive),
  );
}
