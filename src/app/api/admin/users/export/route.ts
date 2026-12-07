import { listUsersUseCase } from "@/application/use-cases/users/list-users";
import { USER_ROLE_LABELS } from "@/domain/entities/user";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import {
  buildXlsx,
  RECORD_DATE_COLUMNS,
  recordDates,
  xlsxResponse,
  type XlsxColumn,
} from "@/infrastructure/export/xlsx";
import { userRepository } from "@/infrastructure/repositories";
import { filterUsers, parseUserFilters } from "@/lib/user-filters";

const COLUMNS: XlsxColumn[] = [
  { header: "ID", width: 6 },
  { header: "Nombre completo", width: 32 },
  { header: "Usuario", width: 20 },
  { header: "Rol", width: 16 },
  { header: "Estado", width: 10 },
  ...RECORD_DATE_COLUMNS,
];

// The users table as on screen (same filters as /admin/users), as an Excel
// workbook. Never the passwords.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const filters = parseUserFilters(Object.fromEntries(new URL(request.url).searchParams));
  const users = filterUsers(await listUsersUseCase(userRepository), filters);
  const rows = users.map((u) => [
    u.id,
    u.name,
    u.username,
    USER_ROLE_LABELS[u.role] ?? u.role,
    u.isActive ? "Activo" : "Inactivo",
    ...recordDates(u),
  ]);
  const workbook = await buildXlsx("Usuarios", COLUMNS, rows);
  return xlsxResponse(workbook, `usuarios-${storeDateKey(new Date())}`);
}
