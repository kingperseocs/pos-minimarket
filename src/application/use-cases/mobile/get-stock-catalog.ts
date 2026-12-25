import type { CategoryRepository } from "@/domain/repositories/category-repository";
import type { InventoryRepository } from "@/domain/repositories/inventory-repository";
import type { PresentationRepository } from "@/domain/repositories/presentation-repository";
import type { ProductRepository } from "@/domain/repositories/product-repository";
import { listActiveCategoriesUseCase } from "@/application/use-cases/categories/list-categories";
import type { SupplierRepository } from "@/domain/repositories/supplier-repository";
import { displayLocationName } from "@/domain/services/location-display";

// Everything the phone app keeps to work without a connection: active
// products, how they are packed, the codes to scan and what is left at each
// place. Fields are picked one by one so prices and costs never leave the
// server: whoever moves stock doesn't see them.
export async function getStockCatalogUseCase(
  repos: {
    inventory: Pick<InventoryRepository, "listLocations" | "listStock">;
    products: Pick<ProductRepository, "findAll">;
    presentations: Pick<PresentationRepository, "listAll">;
    categories: CategoryRepository;
    suppliers: Pick<SupplierRepository, "findAll">;
  },
) {
  const [locations, stock, products, presentations, categories, suppliers] = await Promise.all([
    repos.inventory.listLocations(),
    repos.inventory.listStock(),
    repos.products.findAll(),
    repos.presentations.listAll(),
    listActiveCategoriesUseCase(repos.categories),
    repos.suppliers.findAll(),
  ]);
  const stockOf = new Map(stock.map((s) => [s.productId, s]));
  const active = products.filter((p) => p.isActive);
  const activeIds = new Set(active.map((p) => p.id));

  return {
    // To choose from when registering a product.
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      parentId: c.parentId,
      icon: c.icon,
    })),
    locations: locations.map((l) => ({ id: l.id, name: displayLocationName(l.name), kind: l.kind })),
    // Who brings the goods; their contact and payment data stay here.
    suppliers: suppliers
      .filter((s) => s.isActive)
      .map((s) => ({
        id: s.id,
        name: s.tradeName ?? s.businessName,
        deliveryDays: s.deliveryDays,
      })),
    products: active.map((p) => ({
      id: p.id,
      name: p.name,
      barcode: p.barcode,
      imageUrl: p.imageUrl,
      categoryId: p.categoryId,
      categoryName: p.categoryName,
      categoryIcon: p.categoryIcon,
      tracksExpiry: p.tracksExpiry,
      // Never counted yet: its 0 means "unknown", not "sold out".
      trackStock: p.trackStock,
      minStock: p.minStock,
      criticalStock: p.criticalStock,
      stock: locations.map((l) => ({
        locationId: l.id,
        units: stockOf.get(p.id)?.byLocation[l.id] ?? 0,
      })),
    })),
    presentations: presentations
      .filter((p) => p.isActive && activeIds.has(p.productId))
      .map((p) => ({
        id: p.id,
        productId: p.productId,
        name: p.name,
        unitsTotal: p.unitsTotal,
        barcode: p.barcode,
      })),
  };
}
