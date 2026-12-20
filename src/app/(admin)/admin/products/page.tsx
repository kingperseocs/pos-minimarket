import { PackageOpenIcon, PlusIcon, TagsIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { listCategoriesWithCountsUseCase } from "@/application/use-cases/categories/list-categories";
import { getInventoryUseCase } from "@/application/use-cases/inventory/get-inventory";
import { listAllProductsUseCase } from "@/application/use-cases/products/list-products";
import { listPresentationsUseCase } from "@/application/use-cases/products/save-presentation";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/empty-state";
import {
  ClearFilters,
  ExportButton,
  FilterBar,
  SearchFilter,
  SelectFilter,
  StatusFilter,
} from "@/components/admin/table-filters";
import { groupCategories } from "@/domain/services/categories";
import { filterProducts, parseProductFilters, type ProductFilters } from "@/lib/product-filters";

type Filters = ProductFilters;
import {
  type CategoryOption,
  ProductForm,
} from "@/components/admin/product-form";
import { ProductTable } from "@/components/admin/product-table";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import {
  categoryRepository,
  inventoryRepository,
  presentationRepository,
  productRepository,
} from "@/infrastructure/repositories";
import { stockState, worstState } from "@/domain/services/stock-alert";

async function ProductsContent({ filters }: { filters: Filters }) {
  const [products, categories, inventory, presentations] = await Promise.all([
    listAllProductsUseCase(productRepository),
    listCategoriesWithCountsUseCase(categoryRepository),
    getInventoryUseCase(inventoryRepository),
    listPresentationsUseCase(presentationRepository),
  ]);
  // Total units across Almacén + Tienda; null until the first count.
  const stockById = new Map(
    inventory.stock.map((s) => [s.productId, s.trackStock ? s.total : null]),
  );
  // The worst of the Tienda and the Almacén against the product's levels.
  const storeId = inventory.locations.find((l) => l.kind === "store")?.id;
  const warehouseId = inventory.locations.find((l) => l.kind === "warehouse")?.id;
  const stockStateById = new Map(
    inventory.stock.map((s) => [
      s.productId,
      worstState(
        ...[storeId, warehouseId]
          .filter((id): id is number => id !== undefined)
          .map((id) => stockState(s.byLocation[id] ?? 0, s.minStock, s.criticalStock)),
      ),
    ]),
  );

  const options: CategoryOption[] = categories.map((c) => ({
    id: c.id,
    name: c.name,
    parentId: c.parentId,
    icon: c.icon,
    isActive: c.isActive,
    tracksExpiry: c.tracksExpiry,
    minStock: c.minStock,
    criticalStock: c.criticalStock,
    counterMin: c.counterMin,
  }));
  const { visible, filtering, categoryId } = filterProducts(products, options, presentations, filters);
  const selected = options.find((c) => c.id === categoryId) ?? null;

  if (categories.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Productos" description="Catálogo de Corpac-Hco." />
        <EmptyState
          icon={TagsIcon}
          title="Primero crea una categoría"
          description="Cada producto pertenece a una categoría (Bebidas, Snacks…). Crea al menos una y vuelve aquí para registrar tus productos."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/admin/categories" />}
            >
              Ir a Categorías
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={selected ? `Productos · ${selected.name}` : "Productos"}
        description={
          filtering
            ? `${visible.length} de ${products.length} productos.`
            : "Catálogo de productos disponibles en caja."
        }
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <ProductForm
              categories={options}
              defaultCategoryId={selected?.id}
              trigger={
                <Button>
                  <PlusIcon data-icon="inline-start" />
                  Nuevo Producto
                </Button>
              }
            />
          </div>
        }
      />
      {products.length === 0 && (
        <EmptyState
          icon={PackageOpenIcon}
          title="Aún no hay productos"
          description="Registra el primero con su precio de compra y de venta. Aparecerá en caja cuando tenga stock en Corpac-Hco."
          action={
            <ProductForm
              categories={options}
              trigger={
                <Button>
                  <PlusIcon data-icon="inline-start" />
                  Registrar mi primer producto
                </Button>
              }
            />
          }
        />
      )}
      {products.length > 0 && (
        <FilterBar>
          <SearchFilter placeholder="Buscar por nombre o código" />
          <SelectFilter
            param="categoria"
            aliases={["category"]}
            label="Filtrar por categoría"
            allLabel="Todas las categorías"
            options={groupCategories(options).map(({ category: c, depth }) => ({
              value: String(c.id),
              label: c.isActive ? c.name : `${c.name} (inactiva)`,
              hint: depth === 1 ? `en ${options.find((p) => p.id === c.parentId)?.name}` : undefined,
              indent: depth === 1,
            }))}
          />
          <StatusFilter />
          <ClearFilters href="/admin/products" active={filtering} />
          <ExportButton href="/api/admin/products/export" disabled={visible.length === 0} />
        </FilterBar>
      )}
      {products.length > 0 && (
        <ProductTable
          // Remount on filter change so pagination starts again at page 1.
          key={JSON.stringify(filters)}
          emptyMessage={filtering ? "Ningún producto coincide con estos filtros." : undefined}
          categories={options}
          products={visible.map((p) => ({
            id: p.id,
            name: p.name,
            barcode: p.barcode,
            description: p.description,
            categoryId: p.categoryId,
            categoryName: p.categoryName,
            categoryIcon: p.categoryIcon,
            priceSale: p.priceSale.toString(),
            priceCost: p.priceCost === null ? null : p.priceCost.toString(),
            tracksExpiry: p.tracksExpiryOverride,
            minStock: p.minStockOverride,
            criticalStock: p.criticalStockOverride,
            counterMin: p.counterMinOverride,
            stock: stockById.get(p.id) ?? null,
            stockState: stockStateById.get(p.id) ?? "ok",
            presentations: presentations.filter((x) => x.productId === p.id),
            imageUrl: p.imageUrl,
            netContent: p.netContent === null ? null : String(p.netContent),
            netContentUnit: p.netContentUnit,
            igvAffectation: p.igvAffectation,
            isActive: p.isActive,
          }))}
        />
      )}
    </div>
  );
}

export default async function AdminProductsPage({
  searchParams,
}: PageProps<"/admin/products">) {
  const filters = parseProductFilters(await searchParams);

  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProductsContent filters={filters} />
    </Suspense>
  );
}
