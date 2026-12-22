"use client";

import { KeyRoundIcon, SquarePenIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { resetUserPassword, setUserActive } from "@/actions/users";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  createAlertDialogHandle,
} from "@/components/ui/alert-dialog";
import { createDialogHandle } from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { usePagination } from "@/hooks/use-pagination";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import { initials } from "@/lib/initials";
import { DataTable, ID_COLUMN, IdCell } from "./data-table";
import { DataTablePagination } from "./data-table-pagination";
import { RowActions } from "./row-actions";
import { StatusBadge } from "./status-badge";
import { UserEditForm } from "./user-form";
import { isOfflineError, OFFLINE_ERROR, safeAction } from "@/lib/safe-action";

// The password an account gets when the admin resets it (same value as
// DEFAULT_PASSWORD in the use case, which the client can't import).
const DEFAULT_PASSWORD_LABEL = "password123";

type User = {
  id: number;
  name: string;
  username: string;
  role: string;
  isActive: boolean;
};

const COLUMNS = [
  ID_COLUMN,
  { label: "Usuario" },
  { label: "Rol" },
  { label: "Estado" },
  { label: "Acciones", className: "text-right" },
];

export function UserTable({
  users,
  emptyMessage = "Aún no hay usuarios registrados.",
}: {
  users: User[];
  emptyMessage?: string;
}) {
  const [isPending, startTransition] = useTransition();
  const pagination = usePagination(users);

  function handleToggle(user: User) {
    startTransition(async () => {
      try {
        await setUserActive(user.id, !user.isActive);
        toast.success(user.isActive ? "Usuario desactivado" : "Usuario activado");
      } catch (error) {
        toast.error(isOfflineError(error) ? OFFLINE_ERROR : "No se pudo actualizar el usuario");
      }
    });
  }

  return (
    <DataTable
      columns={COLUMNS}
      isEmpty={users.length === 0}
      emptyMessage={emptyMessage}
      footer={
        <DataTablePagination
          {...pagination}
          onPageChange={pagination.setPage}
          itemLabel="usuarios"
        />
      }
    >
      {pagination.rows.map((user) => (
        <TableRow key={user.id}>
          <IdCell id={user.id} />
          <TableCell>
            <div className="flex items-center gap-3">
              <Avatar size="sm">
                <AvatarFallback>{initials(user.name)}</AvatarFallback>
              </Avatar>
              <div className="leading-tight">
                <div className="font-medium">{user.name}</div>
                <div className="text-xs text-muted-foreground">
                  @{user.username}
                </div>
              </div>
            </div>
          </TableCell>
          <TableCell>
            <Badge variant={user.role === "admin" ? "secondary" : "outline"}>
              {USER_ROLE_LABELS[user.role as UserRole] ?? user.role}
            </Badge>
          </TableCell>
          <TableCell>
            <StatusBadge active={user.isActive} />
          </TableCell>
          <TableCell>
            <UserActions user={user} disabled={isPending} onToggle={() => handleToggle(user)} />
          </TableCell>
        </TableRow>
      ))}
    </DataTable>
  );
}

function UserActions({
  user,
  disabled,
  onToggle,
}: {
  user: User;
  disabled: boolean;
  onToggle: () => void;
}) {
  const [editDialog] = useState(createDialogHandle);
  const [resetDialog] = useState(createAlertDialogHandle);
  const [isResetting, startReset] = useTransition();

  function reset() {
    startReset(async () => {
      const result = await safeAction(() => resetUserPassword(user.id));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Contraseña de ${user.name} restablecida a ${DEFAULT_PASSWORD_LABEL}`);
    });
  }

  return (
    <>
      <RowActions label={user.name} disabled={disabled || isResetting}>
        <DropdownMenuItem onClick={() => editDialog.open(null)}>
          <SquarePenIcon />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => resetDialog.open(null)}>
          <KeyRoundIcon />
          Restablecer contraseña
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {user.isActive ? (
          <DropdownMenuItem variant="destructive" onClick={onToggle}>
            <Trash2Icon />
            Desactivar
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={onToggle}>
            <RotateCcwIcon />
            Activar
          </DropdownMenuItem>
        )}
      </RowActions>
      <UserEditForm user={user} handle={editDialog} />
      <AlertDialog handle={resetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Restablecer la contraseña?</AlertDialogTitle>
            <AlertDialogDescription>
              La contraseña de {user.name} (@{user.username}) pasará a ser{" "}
              <span className="font-mono font-semibold text-foreground">{DEFAULT_PASSWORD_LABEL}</span>.
              Avísale para que entre con ella.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={reset}>Restablecer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
