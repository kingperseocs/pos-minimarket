import type { NetUnit } from "../services/packaging";
import type { IgvAffectation } from "./sale-document";
import type { CategoryIcon } from "./category";

// priceCost/stockQuantity/trackStock exist for a future inventory phase and
// are unused by any phase-1 use case.
export interface Product {
  id: number;
  sku: string | null;
  // Printed on the unit; boxes/displays carry theirs in presentations.
  barcode: string | null;
  name: string;
  description: string | null;
  categoryId: number;
  categoryName: string;
  categoryIcon: CategoryIcon | null;
  priceSale: number;
  priceCost: number | null;
  stockQuantity: number | null;
  trackStock: boolean;
  // Set on the product itself; null = follow the category.
  tracksExpiryOverride: boolean | null;
  // Effective: the override, or else the category's setting.
  tracksExpiry: boolean;
  expiryWarningDays: number;
  // Set on the product itself; null = follow the category.
  minStockOverride: number | null;
  // Effective low-stock threshold (the override or the category's).
  minStock: number;
  // Set on the product itself; null = follow the category.
  criticalStockOverride: number | null;
  // Effective "crítico" level (the override, the category's, or half the minimum).
  criticalStock: number;
  // Set on the product itself; null = follow the category.
  counterMinOverride: number | null;
  // Units the kiosk's counter (mostrador) should hold (the override, the
  // category's, or 1).
  counterMin: number;
  // Units in the Tienda; only filled for what the till sells.
  storeUnits?: number;
  // Of storeUnits, on the counter (what the till sells) and in the backroom.
  counterUnits?: number;
  backroomUnits?: number;
  imageUrl: string | null;
  // One unit's content, as in the catalog ("31.5 g"); null = not entered.
  netContent: number | null;
  netContentUnit: NetUnit | null;
  // SUNAT catalog 07 for its boletas / facturas (10 gravado by default).
  igvAffectation: IgvAffectation;
  isActive: boolean;
  // When the record was created / last edited (for the Excel reports).
  createdAt?: Date;
  updatedAt?: Date;
}

// What the server re-prices a sale against: today's catalog price.
export interface ProductCatalogEntry {
  price: number;
}
