import { Suspense } from "react";
import { listUsersUseCase } from "@/application/use-cases/users/list-users";
import { PageHeader } from "@/components/admin/page-header";
import {
  ClearFilters,
  ExportButton,
  FilterBar,
  SearchFilter,
  SelectFilter,
  StatusFilter,
} from "@/components/admin/table-filters";
import { UserForm } from "@/components/admin/user-form";
import { UserTable } from "@/components/admin/user-table";
import { PageSkeleton } from "@/components/layout/page-skeleton";
import { USER_ROLE_LABELS, USER_ROLES } from "@/domain/entities/user";
import { userRepository } from "@/infrastructure/repositories";
import {
  filterUsers,
  isFilteringUsers,
  parseUserFilters,
  type UserFilters,
} from "@/lib/user-filters";

async function UsersContent({ filters }: { filters: UserFilters }) {
  const allUsers = await listUsersUseCase(userRepository);
  const filtering = isFilteringUsers(filters);
  const visible = filterUsers(allUsers, filters);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Usuarios"
        description="Cuentas con acceso a caja y administración."
        action={<UserForm />}
      />
      {allUsers.length > 0 && (
        <FilterBar>
          <SearchFilter placeholder="Buscar por nombre o usuario" />
          <SelectFilter
            param="rol"
            label="Filtrar por rol"
            allLabel="Todos los roles"
            options={USER_ROLES.map((role) => ({ value: role, label: USER_ROLE_LABELS[role] }))}
          />
          <StatusFilter />
          <ClearFilters href="/admin/users" active={filtering} />
          <ExportButton href="/api/admin/users/export" disabled={visible.length === 0} />
        </FilterBar>
      )}
      <UserTable
        key={JSON.stringify(filters)}
        users={visible.map((u) => ({
          id: u.id,
          name: u.name,
          username: u.username,
          role: u.role,
          isActive: u.isActive,
        }))}
        emptyMessage={filtering ? "Ningún usuario coincide con estos filtros." : undefined}
      />
    </div>
  );
}

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const filters = parseUserFilters(await searchParams);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <UsersContent filters={filters} />
    </Suspense>
  );
}
