import type { AuditEventType } from "@/domain/entities/audit";
import { WORKER_STATUS_LABELS, type WorkerStatus } from "@/domain/entities/worker";

// Plain-language detail of a worker event for the "Historial" spreadsheet,
// built from the event's payload (what changed, from what to what).

const FIELD_LABELS: Record<string, string> = {
  dni: "DNI",
  fullName: "Nombre",
  company: "Empresa",
  birthDate: "Fecha de nacimiento",
  badgePhotoKey: "Foto del fotocheck",
};

const CHANNELS: Record<string, string> = {
  online: "en caja",
  offline: "en caja, sin internet",
  "mis-puntos": "en «Mis puntos»",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// YYYY-MM-DD → DD/MM/YYYY; anything else as it is.
function formatDate(value: unknown) {
  const text = value == null || value === "" ? "" : String(value);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

const shown = (value: unknown) => (value == null || value === "" ? "(vacío)" : String(value));
const statusLabel = (value: unknown) =>
  WORKER_STATUS_LABELS[value as WorkerStatus] ?? shown(value);

function fieldChange(field: string, from: unknown, to: unknown) {
  const label = FIELD_LABELS[field] ?? field;
  // Photo keys mean nothing to a person: only say what happened.
  if (field === "badgePhotoKey") return `${label}: ${from ? "cambiada" : "agregada"}`;
  if (field === "birthDate") return `${label}: ${shown(formatDate(from))} → ${shown(formatDate(to))}`;
  return `${label}: ${shown(from)} → ${shown(to)}`;
}

export function workerEventDetail(type: AuditEventType, payload: Record<string, unknown>): string {
  const channel = CHANNELS[String(payload.channel ?? "")];
  const parts: string[] = [];

  switch (type) {
    case "worker_registered":
      parts.push(payload.nameSource === "api" ? "Nombre de RENIEC" : "Nombre escrito a mano");
      if (payload.company) parts.push(`Empresa: ${payload.company}`);
      break;
    case "worker_approved":
    case "worker_rejected":
    case "worker_suspended":
    case "worker_reactivated":
      if (payload.from || payload.to) parts.push(`${statusLabel(payload.from)} → ${statusLabel(payload.to)}`);
      break;
    case "worker_updated": {
      const from = isRecord(payload.from) ? payload.from : {};
      const to = isRecord(payload.to) ? payload.to : {};
      for (const field of Object.keys(to)) parts.push(fieldChange(field, from[field], to[field]));
      break;
    }
    case "worker_name_updated":
      parts.push(fieldChange("fullName", payload.from, payload.to));
      break;
    case "worker_birth_date_updated":
      parts.push(fieldChange("birthDate", payload.from, payload.to));
      break;
  }

  if (channel) parts.push(`(${channel})`);
  return parts.join(" · ");
}
