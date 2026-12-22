import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { IgvAffectation } from "@/domain/entities/sale-document";
import type { CategoryIcon } from "@/domain/entities/category";
import type { Product, ProductCatalogEntry } from "@/domain/entities/product";
import { tracksExpiry } from "@/domain/services/expiry";
import { effectiveCounterMin } from "@/domain/services/counter-stock";
import { effectiveCriticalStock, effectiveMinStock } from "@/domain/services/stock-alert";
import type { NetUnit } from "@/domain/services/packaging";
import type {
  CreateProductData,
  ProductRepository,
  StockLevelsData,
  UpdateProductData,
} from "@/domain/repositories/product-repository";
import { db } from "@/infrastructure/db/client";
import {
  categories,
  locations,
  products,
  stockLevels,
} from "@/infrastructure/db/schema";

type ProductRow = {
  product: typeof products.$inferSelect;
  category: typeof categories.$inferSelect;
};

function toProduct({ product: row, category }: ProductRow): Product {
  const minStock = effectiveMinStock(row.minStock, category.minStock);
  return {
    id: row.id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    description: row.description,
    categoryId: row.categoryId,
    categoryName: category.name,
    categoryIcon: category.icon as CategoryIcon | null,
    priceSale: Number(row.priceSale),
    priceCost: row.priceCost === null ? null : Number(row.priceCost),
    stockQuantity: row.stockQuantity,
    trackStock: row.trackStock,
    tracksExpiryOverride: row.tracksExpiry,
    tracksExpiry: tracksExpiry(row.tracksExpiry, category.tracksExpiry),
    expiryWarningDays: category.expiryWarningDays,
    minStockOverride: row.minStock,
    minStock,
    criticalStockOverride: row.criticalStock,
    criticalStock: effectiveCriticalStock(row.criticalStock, category.criticalStock, minStock),
    counterMinOverride: row.counterMin,
    counterMin: effectiveCounterMin(row.counterMin, category.counterMin),
    imageUrl: row.imageUrl,
    netContent: row.netContent === null ? null : Number(row.netContent),
    netContentUnit: row.netContentUnit as NetUnit | null,
    igvAffectation: row.igvAffectation as IgvAffectation,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// Every read joins the category: products are always shown with its name,
// and ordered the same way the POS sidebar is.
function selectProducts() {
  return db
    .select({ product: products, category: categories })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id));
}

const order = [
  asc(categories.sortOrder),
  asc(categories.name),
  asc(products.name),
];

export class DrizzleProductRepository implements ProductRepository {
  // Every active product, with its units on the shop floor: the till shows
  // the ones at 0 too (greyed out, "Sin stock") instead of hiding them.
  async findSellable(): Promise<Product[]> {
    const rows = await selectProducts()
      .where(and(eq(products.isActive, true), eq(categories.isActive, true)))
      .orderBy(...order);
    if (rows.length === 0) return [];

    // Units on the shop floor, for the "Quedan N" badge at the till.
    const levels = await db
      .select({
        productId: stockLevels.productId,
        quantity: stockLevels.quantity,
        counter: stockLevels.counterQuantity,
      })
      .from(stockLevels)
      .innerJoin(locations, eq(locations.id, stockLevels.locationId))
      .where(
        and(
          eq(locations.kind, "store"),
          inArray(
            stockLevels.productId,
            rows.map((r) => r.product.id),
          ),
        ),
      );
    const storeUnits = new Map<number, number>();
    const counterUnits = new Map<number, number>();
    for (const level of levels) {
      storeUnits.set(level.productId, (storeUnits.get(level.productId) ?? 0) + level.quantity);
      counterUnits.set(level.productId, (counterUnits.get(level.productId) ?? 0) + level.counter);
    }
    return rows.map((row) => {
      const store = storeUnits.get(row.product.id) ?? 0;
      const counter = counterUnits.get(row.product.id) ?? 0;
      return {
        ...toProduct(row),
        storeUnits: store,
        counterUnits: counter,
        backroomUnits: Math.max(store, 0) - counter,
      };
    });
  }

  async findAll(): Promise<Product[]> {
    const rows = await selectProducts().orderBy(...order);

    return rows.map(toProduct);
  }

  async findById(id: number): Promise<Product | null> {
    const [row] = await selectProducts()
      .where(eq(products.id, id))
      .limit(1);

    return row ? toProduct(row) : null;
  }

  async create(data: CreateProductData): Promise<number> {
    const [row] = await db.insert(products).values({
      name: data.name,
      barcode: data.barcode,
      description: data.description,
      categoryId: data.categoryId,
      priceSale: data.priceSale.toString(),
      priceCost: data.priceCost?.toString() ?? null,
      tracksExpiry: data.tracksExpiry,
      minStock: data.minStock,
      criticalStock: data.criticalStock,
      counterMin: data.counterMin ?? null,
      imageUrl: data.imageUrl ?? null,
      netContent: data.netContent?.toString() ?? null,
      netContentUnit: data.netContentUnit,
      igvAffectation: data.igvAffectation,
    }).returning({ id: products.id });
    return row.id;
  }

  async update(data: UpdateProductData): Promise<void> {
    await db
      .update(products)
      .set({
        name: data.name,
        barcode: data.barcode,
        description: data.description,
        categoryId: data.categoryId,
        priceSale: data.priceSale.toString(),
        priceCost: data.priceCost?.toString() ?? null,
        tracksExpiry: data.tracksExpiry,
        minStock: data.minStock,
        criticalStock: data.criticalStock,
        counterMin: data.counterMin ?? null,
        imageUrl: data.imageUrl,
        netContent: data.netContent?.toString() ?? null,
        netContentUnit: data.netContentUnit,
        igvAffectation: data.igvAffectation,
        updatedAt: new Date(),
      })
      .where(eq(products.id, data.id));
  }

  async updateStockLevels(rows: StockLevelsData[]): Promise<void> {
    if (rows.length === 0) return;
    await db.transaction(async (tx) => {
      const updatedAt = new Date();
      for (const row of rows) {
        await tx
          .update(products)
          .set({ minStock: row.minStock, criticalStock: row.criticalStock, updatedAt })
          .where(eq(products.id, row.productId));
      }
    });
  }

  async setActive(id: number, isActive: boolean): Promise<void> {
    await db
      .update(products)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(products.id, id));
  }

  async existsByBarcode(barcode: string, excludeId?: number) {
    const sameCode = eq(products.barcode, barcode);
    const [row] = await db
      .select({ id: products.id })
      .from(products)
      .where(excludeId ? and(sameCode, ne(products.id, excludeId)) : sameCode)
      .limit(1);
    return row !== undefined;
  }

  async isImageInUse(imageUrl: string): Promise<boolean> {
    const [row] = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.imageUrl, imageUrl))
      .limit(1);

    return row !== undefined;
  }

  async findCatalogByIds(ids: number[]): Promise<Map<number, ProductCatalogEntry>> {
    if (ids.length === 0) return new Map();

    const rows = await db
      .select({
        id: products.id,
        priceSale: products.priceSale,
      })
      .from(products)
      .where(inArray(products.id, ids));

    return new Map(rows.map((row) => [row.id, { price: Number(row.priceSale) }]));
  }
}
