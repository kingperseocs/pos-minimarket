import { PlusIcon } from "lucide-react";
import { Suspense } from "react";
import { listActiveCategoriesUseCase } from "@/application/use-cases/categories/list-categories";
import { listSuppliersUseCase } from "@/application/use-cases/suppliers/save-supplier";
import { PageHeader } from "@/components/admin/page-header";
import { StockFlowGuide } from "@/components/admin/inventory/stock-flow-guide";
import { SupplierForm } from "@/components/admin/suppliers/supplier-form";
import { SupplierTable } from "@/components/admin/suppliers/supplier-table";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import {
  ClearFilters,
  ExportButton,
  FilterBar,
  SearchFilter,
  SelectFilter,
  StatusFilter,
} from "@/components/admin/table-filters";
import {
  categoryRepository,
  supplierRepository,
} from "@/infrastructure/repositories";
import { groupCategories } from "@/domain/services/categories";
import {
  filterSuppliers,
  isFiltering,
  parseSupplierFilters,
  type SupplierFilters,
} from "@/lib/supplier-filters";

async function SuppliersContent({ filters }: { filters: SupplierFilters }) {
  const [suppliers, categories] = await Promise.all([
    listSuppliersUseCase(supplierRepository),
    listActiveCategoriesUseCase(categoryRepository),
  ]);
  const options = categories.map((c) => ({
    id: c.id,
    name: c.name,
    icon: c.icon,
    parentId: c.parentId,
  }));
  const filtering = isFiltering(filters);
  const visible = filterSuppliers(suppliers, options, filters);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Proveedores"
        description="Empresas a las que compras y las categorías que te traen."
        action={
          <div className="flex items-center gap-2">
            <StockFlowGuide />
            <SupplierForm
              categories={options}
              trigger={
                <Button>
                  <PlusIcon data-icon="inline-start" />
                  Nuevo proveedor
                </Button>
              }
            />
          </div>
        }
      />
      {suppliers.length > 0 && (
        <FilterBar>
          <SearchFilter placeholder="Buscar por RUC o nombre" />
          <SelectFilter
            param="categoria"
            label="Filtrar por categoría"
            allLabel="Todas las categorías"
            options={groupCategories(options).map(({ category: c, depth }) => ({
              value: String(c.id),
              label: c.name,
              hint: depth === 1 ? `en ${options.find((p) => p.id === c.parentId)?.name}` : undefined,
              indent: depth === 1,
            }))}
          />
          <StatusFilter />
          <SearchFilter param="vendedor" placeholder="Vendedor o celular" />
          <ClearFilters href="/admin/suppliers" active={filtering} />
          <ExportButton href="/api/admin/suppliers/export" disabled={visible.length === 0} />
        </FilterBar>
      )}
      <SupplierTable
        key={JSON.stringify(filters)}
        suppliers={visible}
        categories={options}
        emptyMessage={filtering ? "Ningún proveedor coincide con estos filtros." : undefined}
      />
    </div>
  );
}

export default async function AdminSuppliersPage({
  searchParams,
}: PageProps<"/admin/suppliers">) {
  const filters = parseSupplierFilters(await searchParams);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SuppliersContent filters={filters} />
    </Suspense>
  );
}
