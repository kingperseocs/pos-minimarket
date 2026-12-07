"use client";

import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AUDIT_EVENT_LABELS, type AuditEvent } from "@/domain/entities/audit";
import { USER_ROLE_LABELS, type UserRole } from "@/domain/entities/user";
import {
  AUDIT_MODULE_LABELS,
  auditEventChanges,
  auditEventDescription,
  auditEventModule,
} from "@/lib/audit-log";
import { cn } from "@/lib/utils";
import { auditDateTime, eventTone } from "./audit-format";

// "Detalle de auditoría": what happened, who, from where, and every field
// it changed (before → after) in plain language.
export function AuditEventDialog({
  event,
  onOpenChange,
}: {
  event: AuditEvent | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={event !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Detalle de auditoría</DialogTitle>
          <DialogDescription>Acción registrada y cambios asociados.</DialogDescription>
        </DialogHeader>
        {event && <Detail event={event} />}
      </DialogContent>
    </Dialog>
  );
}

function Detail({ event }: { event: AuditEvent }) {
  const changes = auditEventChanges(event.type, event.payload);
  const role = event.actorRole ? (USER_ROLE_LABELS[event.actorRole as UserRole] ?? event.actorRole) : null;
  // Done without internet: the server got it later than it happened.
  const late = event.createdAt.getTime() - event.occurredAt.getTime() > 60_000;

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid gap-x-6 gap-y-4 rounded-xl border bg-muted/30 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Fecha / hora">{auditDateTime(event.occurredAt)}</Field>
        <Field label="Módulo">
          <Badge variant="outline">{AUDIT_MODULE_LABELS[auditEventModule(event.type)]}</Badge>
        </Field>
        <Field label="Acción">
          <Badge variant="secondary" className={cn(eventTone(event.type))}>
            {AUDIT_EVENT_LABELS[event.type] ?? event.type}
          </Badge>
        </Field>
        <Field label="N° de registro">
          <span className="font-mono text-xs">#{event.id}</span>
        </Field>
        <Field label="Hecho por">
          {event.actorName ?? (event.workerName ? "El propio trabajador" : "—")}
          {role && <span className="block text-xs text-muted-foreground">{role}</span>}
        </Field>
        <Field label="Trabajador">
          {event.workerName ?? "—"}
          {event.workerDni && <span className="block text-xs text-muted-foreground">DNI {event.workerDni}</span>}
        </Field>
        <Field label="IP">
          <span className="font-mono text-xs">{event.ip ?? "No registrada"}</span>
        </Field>
        {late && <Field label="Llegó al servidor">{auditDateTime(event.createdAt)}</Field>}
        <Field label="Descripción" className="sm:col-span-2 lg:col-span-4">
          {auditEventDescription(event) || "—"}
        </Field>
      </dl>

      <section className="flex flex-col gap-2">
        <h3 className="font-medium">Cambios ({changes.length})</h3>
        {changes.length === 0 ? (
          <p className="rounded-lg border bg-muted/30 p-4 text-muted-foreground">Sin cambios de datos.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Campo</th>
                  <th className="px-3 py-2 font-medium">Valor anterior</th>
                  <th className="px-3 py-2 font-medium">Valor nuevo</th>
                </tr>
              </thead>
              <tbody>
                {changes.map((change, index) => (
                  <tr key={`${change.field}-${index}`} className="border-t align-top even:bg-muted/20">
                    <td className="px-3 py-2 font-medium">{change.field}</td>
                    <td className="px-3 py-2 break-words text-muted-foreground">{change.before}</td>
                    <td className="px-3 py-2 break-words">{change.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Field({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 break-words">{children}</dd>
    </div>
  );
}
