"use client";

import { Columns3Icon, EyeIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import {
  ClearFilters,
  ExportButton,
  FilterBar,
  SearchFilter,
  SelectFilter,
  useParamWriter,
} from "@/components/admin/table-filters";
import { DataTable } from "@/components/admin/data-table";
import { DataTablePagination } from "@/components/admin/data-table-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableCell, TableRow } from "@/components/ui/table";
import { AUDIT_EVENT_LABELS, type AuditEvent, type AuditEventType } from "@/domain/entities/audit";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import {
  AUDIT_MODULE_LABELS,
  AUDIT_MODULES,
  type AuditModule,
  auditEventDescription,
  auditEventModule,
  auditEventTypesOf,
} from "@/lib/audit-log";
import { AUDIT_PAGE_SIZES } from "@/lib/audit-log-filters";
import { cn } from "@/lib/utils";
import { AuditEventDialog } from "./audit-event-dialog";
import { auditDateTime, eventTone } from "./audit-format";

// Columns the admin may hide ("Columnas"); ID, date and action always show.
const OPTIONAL_COLUMNS = [
  { key: "modulo", label: "Módulo" },
  { key: "trabajador", label: "Trabajador" },
  { key: "hechoPor", label: "Hecho por" },
  { key: "ip", label: "IP" },
  { key: "descripcion", label: "Descripción" },
] as const;
type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number]["key"];

// Hidden columns live in this device's localStorage, so the choice stays
// after a reload without a setting in the database.
const STORAGE_KEY = "audit-log-hidden-columns";
const STORAGE_EVENT = "audit-log-columns";

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STORAGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STORAGE_EVENT, onChange);
  };
}

function useHiddenColumns() {
  const raw = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(STORAGE_KEY) ?? "",
    () => "",
  );
  const hidden = new Set(raw.split(",").filter(Boolean) as OptionalColumn[]);
  function toggle(key: OptionalColumn) {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    window.localStorage.setItem(STORAGE_KEY, [...next].join(","));
    window.dispatchEvent(new Event(STORAGE_EVENT));
  }
  return { hidden, toggle };
}

export function AuditLog({
  events,
  total,
  page,
  pageSize,
  module,
  hasFilters,
  clearHref,
}: {
  events: AuditEvent[];
  total: number;
  page: number;
  pageSize: number;
  module?: AuditModule;
  hasFilters: boolean;
  clearHref: string;
}) {
  const { hidden, toggle } = useHiddenColumns();
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const show = (key: OptionalColumn) => !hidden.has(key);

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, startTransition] = useTransition();
  function goToPage(next: number) {
    const query = new URLSearchParams(params.toString());
    if (next > 1) query.set("pagina", String(next));
    else query.delete("pagina");
    startTransition(() => router.replace(`${pathname}?${query.toString()}`, { scroll: false }));
  }

  const actionTypes: AuditEventType[] = module
    ? auditEventTypesOf(module)
    : (Object.keys(AUDIT_EVENT_LABELS) as AuditEventType[]);
  const columns = [
    { label: "ID", className: "w-20" },
    { label: "Fecha / hora" },
    ...(show("modulo") ? [{ label: "Módulo" }] : []),
    { label: "Acción" },
    ...(show("trabajador") ? [{ label: "Trabajador" }] : []),
    ...(show("hechoPor") ? [{ label: "Hecho por" }] : []),
    ...(show("ip") ? [{ label: "IP" }] : []),
    ...(show("descripcion") ? [{ label: "Descripción" }] : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <FilterBar>
        <SearchFilter placeholder="Trabajador, usuario, DNI, IP o descripción" />
        <SelectFilter
          param="modulo"
          label="Módulo"
          allLabel="Todos los módulos"
          options={AUDIT_MODULES.map((m) => ({ value: m, label: AUDIT_MODULE_LABELS[m] }))}
          className="sm:w-48"
        />
        <SelectFilter
          param="accion"
          label="Acción"
          allLabel="Todas las acciones"
          options={actionTypes
            .map((t) => ({ value: t, label: AUDIT_EVENT_LABELS[t] }))
            .sort((a, b) => a.label.localeCompare(b.label, "es"))}
          className="sm:w-64"
        />
        <ClearFilters href={clearHref} active={hasFilters} />
        <ExportButton href="/api/admin/audit/export" disabled={total === 0} />
      </FilterBar>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageSizeSelect value={pageSize} />
        <ColumnsMenu hidden={hidden} onToggle={toggle} />
      </div>

      <DataTable
        columns={columns}
        isEmpty={events.length === 0}
        emptyMessage={hasFilters ? "Ningún registro con estos filtros." : "Sin actividad en este periodo."}
        footer={
          <DataTablePagination
            page={page}
            pageCount={Math.max(1, Math.ceil(total / pageSize))}
            pageSize={pageSize}
            total={total}
            onPageChange={goToPage}
            itemLabel="registros"
          />
        }
      >
        {events.map((event) => {
          const description = auditEventDescription(event);
          const role = event.actorRole
            ? (USER_ROLE_LABELS[event.actorRole as UserRole] ?? event.actorRole)
            : null;
          return (
            <TableRow key={event.id}>
              <TableCell>
                <Button
                  variant="outline"
                  size="sm"
                  className="font-mono text-xs tabular-nums"
                  title="Ver detalle"
                  onClick={() => setSelected(event)}
                >
                  <EyeIcon data-icon="inline-start" />
                  {event.id}
                </Button>
              </TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                {auditDateTime(event.occurredAt)}
              </TableCell>
              {show("modulo") && (
                <TableCell>
                  <Badge variant="outline">{AUDIT_MODULE_LABELS[auditEventModule(event.type)]}</Badge>
                </TableCell>
              )}
              <TableCell>
                <Badge variant="secondary" className={cn("h-auto whitespace-normal text-left", eventTone(event.type))}>
                  {AUDIT_EVENT_LABELS[event.type] ?? event.type}
                </Badge>
              </TableCell>
              {show("trabajador") && (
                <TableCell className="text-sm">
                  {event.workerName ? (
                    <>
                      <div>{event.workerName}</div>
                      <div className="text-xs text-muted-foreground">DNI {event.workerDni}</div>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              )}
              {show("hechoPor") && (
                <TableCell className="text-sm">
                  <div>{event.actorName ?? (event.workerName ? "El propio trabajador" : "—")}</div>
                  {role && <div className="text-xs text-muted-foreground">{role}</div>}
                </TableCell>
              )}
              {show("ip") && (
                <TableCell className="font-mono text-xs text-muted-foreground">{event.ip ?? "—"}</TableCell>
              )}
              {show("descripcion") && (
                <TableCell className="max-w-80 truncate text-sm text-muted-foreground" title={description}>
                  {description || "—"}
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </DataTable>

      <AuditEventDialog event={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </div>
  );
}

const PAGE_SIZE_ITEMS = AUDIT_PAGE_SIZES.map((size) => ({ value: String(size), label: String(size) }));

function PageSizeSelect({ value }: { value: number }) {
  const { write, isPending } = useParamWriter();
  return (
    <div className="flex items-center gap-2 text-sm text-muted-foreground">
      <Select
        value={String(value)}
        items={PAGE_SIZE_ITEMS}
        onValueChange={(next) => write("por", next && next !== String(AUDIT_PAGE_SIZES[0]) ? String(next) : null)}
      >
        <SelectTrigger aria-label="Registros por página" aria-busy={isPending} className="w-20">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_SIZE_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      Registros por página
    </div>
  );
}

function ColumnsMenu({
  hidden,
  onToggle,
}: {
  hidden: Set<OptionalColumn>;
  onToggle: (key: OptionalColumn) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        <Columns3Icon data-icon="inline-start" />
        Columnas
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56">
        <p className="text-xs font-medium text-muted-foreground">Columnas visibles</p>
        {OPTIONAL_COLUMNS.map((column) => (
          <label key={column.key} className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 hover:bg-muted">
            <input
              type="checkbox"
              className="size-4 accent-primary"
              checked={!hidden.has(column.key)}
              onChange={() => onToggle(column.key)}
            />
            {column.label}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
