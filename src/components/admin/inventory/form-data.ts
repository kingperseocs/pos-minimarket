import { listActiveCategoriesUseCase } from "@/application/use-cases/categories/list-categories";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { listLocationsUseCase } from "@/application/use-cases/locations/manage-locations";
import { listAllProductsUseCase } from "@/application/use-cases/products/list-products";
import { listPresentationsUseCase } from "@/application/use-cases/products/save-presentation";
import { listSuppliersUseCase } from "@/application/use-cases/suppliers/save-supplier";
import {
  categoryRepository,
  inventoryRepository,
  locationRepository,
  presentationRepository,
  productRepository,
  receivingRepository,
  supplierRepository,
} from "@/infrastructure/repositories";
import type {
  ReceiptPresentationOption,
  ReceiptProductOption,
  ReceiptSupplierOption,
} from "./receipt-form";
import type { TransferDestination, TransferProductOption } from "./transfer-form";
import { isPointOfSale } from "@/domain/entities/inventory";
import { weekdayOf } from "@/domain/services/attendance";
import { storeDateKey } from "@/domain/value-objects/store-time";


// The Almacén's reception screen: the shared data without prices, plus what
// was already bought from each supplier.
export async function loadReceptionData() {
  const [data, supplierProductIds, categories] = await Promise.all([
    loadReceiptFormData({ withPrices: false }),
    receivingRepository.productIdsBySupplier(),
    listActiveCategoriesUseCase(categoryRepository),
  ]);
  return {
    ...data,
    supplierProductIds,
    categories: categories.map((c) => ({ id: c.id, parentId: c.parentId })),
    // Today's weekday in store time, for "Llegan hoy".
    todayWeekday: weekdayOf(storeDateKey(new Date())),
  };
}

// Shared by the admin and the warehouse screens. The Almacén only counts
// what arrives: it gets no prices.
export async function loadReceiptFormData(
  { withPrices = true }: { withPrices?: boolean } = {},
): Promise<{
  products: ReceiptProductOption[];
  presentations: ReceiptPresentationOption[];
  suppliers: ReceiptSupplierOption[];
}> {
  const [products, presentations, suppliers] = await Promise.all([
    listAllProductsUseCase(productRepository),
    listPresentationsUseCase(presentationRepository),
    listSuppliersUseCase(supplierRepository),
  ]);
  return {
    products: products
      .filter((p) => p.isActive)
      .map((p) => ({
        id: p.id,
        name: p.name,
        categoryId: p.categoryId,
        tracksExpiry: p.tracksExpiry,
        barcode: p.barcode,
        imageUrl: p.imageUrl,
        ...(withPrices ? { priceSale: p.priceSale } : {}),
      })),
    presentations: presentations
      .filter((p) => p.isActive)
      .map((p) => ({
        id: p.id,
        productId: p.productId,
        name: p.name,
        unitsTotal: p.unitsTotal,
        parentId: p.parentId,
        qtyOfParent: p.qtyOfParent,
        barcode: p.barcode,
        supplierCode: p.supplierCode,
      })),
    suppliers: suppliers
      .filter((s) => s.isActive)
      .map((s) => ({
        id: s.id,
        name: s.tradeName ?? s.businessName,
        categoryIds: s.categories.map((c) => c.id),
        deliveryDays: s.deliveryDays,
        deliveryTimeFrom: s.deliveryTimeFrom,
        deliveryTimeTo: s.deliveryTimeTo,
      })),
  };
}

// Only what is physically in the Almacén can be moved.
export async function loadTransferFormData(): Promise<{
  products: TransferProductOption[];
  destinations: TransferDestination[];
}> {
  const [{ locations, stock }, presentations, products, points] = await Promise.all([
    getInventoryUseCase(inventoryRepository),
    listPresentationsUseCase(presentationRepository),
    listAllProductsUseCase(productRepository),
    listLocationsUseCase(locationRepository),
  ]);
  const unitCodes = new Map(products.map((p) => [p.id, p.barcode]));
  const warehouseId = locations.find((l) => l.kind === "warehouse")?.id;
  // Active points of sale, the kiosk first (it's preselected).
  const destinations = points
    .filter((p) => p.isActive && isPointOfSale(p.kind))
    .map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      address: p.address,
      cover: p.photos[0]?.url ?? null,
    }));
  if (warehouseId === undefined) return { products: [], destinations };
  const pointIds = destinations.map((d) => d.id);
  const options = stock
    .filter((s) => s.isActive && (s.byLocation[warehouseId] ?? 0) > 0)
    .map((s) => ({
      id: s.productId,
      name: s.productName,
      available: s.byLocation[warehouseId],
      atPoint: Object.fromEntries(pointIds.map((id) => [id, s.byLocation[id] ?? 0])),
      barcode: unitCodes.get(s.productId) ?? null,
      minStock: s.minStock,
      presentations: presentations
        .filter((p) => p.productId === s.productId && p.isActive)
        .map((p) => ({
          id: p.id,
          name: p.name,
          unitsTotal: p.unitsTotal,
          barcode: p.barcode,
          parentId: p.parentId,
          qtyOfParent: p.qtyOfParent,
        })),
    }));
  return { products: options, destinations };
}
