// Filters of "Ventas realizadas" (?date, ?estado, ?tipo). The page and its
// Excel use the same ones, so the file has exactly the sales on screen.

import {
  SALE_DOCUMENT_STATUS_LABELS,
  SALE_DOCUMENT_TYPE_LABELS,
  type SaleDocumentStatus,
  type SaleDocumentType,
} from "@/domain/entities/sale-document";

export interface SalesFilters {
  // YYYY-MM-DD, a store day; never in the future.
  date: string;
  status?: SaleDocumentStatus;
  docType?: SaleDocumentType;
}

export function parseSalesFilters(params: Record<string, unknown>, today: string): SalesFilters {
  const date = typeof params.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : today;
  const status =
    typeof params.estado === "string" && params.estado in SALE_DOCUMENT_STATUS_LABELS
      ? (params.estado as SaleDocumentStatus)
      : undefined;
  const docType =
    typeof params.tipo === "string" && params.tipo in SALE_DOCUMENT_TYPE_LABELS
      ? (params.tipo as SaleDocumentType)
      : undefined;
  return { date: date > today ? today : date, status, docType };
}
