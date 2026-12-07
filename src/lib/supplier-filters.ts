// Filters of the suppliers table (?q, ?categoria, ?estado, ?vendedor). The
// page and the Excel export use the same ones, so the file has exactly the
// rows on screen.

import type { Supplier } from "@/domain/entities/supplier";
import { withSubcategories } from "@/domain/services/categories";
import {
  matchesQuery,
  matchesStatus,
  paramText,
  parseId,
  parseStatus,
  type StatusFilter,
} from "./table-filters";

export interface SupplierFilters {
  q: string;
  categoryId: number | null;
  status: StatusFilter | null;
  // Salesperson's name or phone, in one box.
  seller: string;
}

export function parseSupplierFilters(params: Record<string, unknown>): SupplierFilters {
  return {
    q: paramText(params.q),
    categoryId: parseId(params.categoria),
    status: parseStatus(params.estado),
    seller: paramText(params.vendedor),
  };
}

export function isFiltering(filters: SupplierFilters): boolean {
  return filters.q !== "" || filters.categoryId !== null || filters.status !== null || filters.seller !== "";
}

const digits = (phone: string | null) => phone?.replace(/\D/g, "") ?? null;

export function filterSuppliers(
  suppliers: Supplier[],
  categories: { id: number; parentId: number | null }[],
  filters: SupplierFilters,
): Supplier[] {
  return suppliers.filter(
    (s) =>
      matchesQuery(filters.q, s.ruc, s.businessName, s.tradeName) &&
      // "962 208 505" is found typing it with or without spaces.
      matchesQuery(filters.seller, s.contactName, s.phone, digits(s.phone)) &&
      // A supplier of the main category also delivers its subcategories.
      (filters.categoryId === null ||
        withSubcategories(
          categories,
          s.categories.map((c) => c.id),
        ).includes(filters.categoryId)) &&
      matchesStatus(filters.status, s.isActive),
  );
}
