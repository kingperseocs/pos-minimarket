import type { AuditEventType } from "@/domain/entities/audit";
import type { WorkerStatus } from "@/domain/entities/worker";
import { ValidationError, WorkerNotFoundError } from "@/domain/errors";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import type { IdentityLookup } from "@/domain/repositories/identity-lookup";
import type { WorkerRepository } from "@/domain/repositories/worker-repository";
import { workerBirthDateSchema, workerUpdateSchema } from "@/application/validation/worker";
import { withTimeout } from "./lookup-dni";

export type WorkerAction = "approve" | "reject" | "suspend" | "reactivate";

// Allowed transitions: only these keep the audit trail meaningful.
const TRANSITIONS: Record<
  WorkerAction,
  { from: WorkerStatus[]; to: WorkerStatus; event: AuditEventType }
> = {
  approve: { from: ["pending"], to: "active", event: "worker_approved" },
  reject: { from: ["pending"], to: "rejected", event: "worker_rejected" },
  suspend: { from: ["active", "pending"], to: "suspended", event: "worker_suspended" },
  reactivate: { from: ["suspended"], to: "active", event: "worker_reactivated" },
};

export async function listWorkersUseCase(
  repo: WorkerRepository,
  status?: WorkerStatus,
) {
  const [workers, counts] = await Promise.all([
    repo.findAll(status),
    repo.countByStatus(),
  ]);
  return { workers, counts };
}

export async function getWorkerDetailUseCase(repo: WorkerRepository, id: number) {
  const worker = await repo.findById(id);
  if (!worker) throw new WorkerNotFoundError();
  return { worker, purchases: await repo.purchaseHistory(id, 30) };
}

export async function setWorkerStatusUseCase(
  deps: { workers: WorkerRepository; audit: AuditRepository },
  workerId: number,
  action: WorkerAction,
  actorId: number,
) {
  const transition = TRANSITIONS[action];
  if (!transition) throw new ValidationError("Acción no válida");

  const worker = await deps.workers.findById(workerId);
  if (!worker) throw new WorkerNotFoundError();
  if (!transition.from.includes(worker.status)) {
    throw new ValidationError("El trabajador ya cambió de estado. Recarga la página.");
  }

  await deps.workers.setStatus(worker.id, transition.to, actorId);
  await deps.audit.record({
    type: transition.event,
    actorId,
    workerId: worker.id,
    payload: {
      from: worker.status,
      to: transition.to,
      pendingReason: worker.pendingReason,
    },
    occurredAt: new Date(),
  });
}

// Admin re-checks a manually typed name against RENIEC and adopts it.
export async function refreshWorkerNameUseCase(
  deps: { workers: WorkerRepository; audit: AuditRepository; identity: IdentityLookup },
  workerId: number,
  actorId: number,
  timeoutMs: number,
) {
  const worker = await deps.workers.findById(workerId);
  if (!worker) throw new WorkerNotFoundError();

  let fullName: string;
  try {
    fullName = (await withTimeout(deps.identity.lookupDni(worker.dni), timeoutMs))
      .fullName;
  } catch {
    throw new ValidationError(
      "No se pudo consultar RENIEC en este momento. Intenta más tarde.",
    );
  }

  await deps.workers.updateName(worker.id, fullName, "api");
  await deps.audit.record({
    type: "worker_name_updated",
    actorId,
    workerId: worker.id,
    payload: { from: worker.fullName, to: fullName },
    occurredAt: new Date(),
  });

  return { fullName, changed: fullName !== worker.fullName };
}

// Admin fills in or corrects the birth date (workers registered before it
// was asked have none, so they get no birthday gift until then).
export async function updateWorkerBirthDateUseCase(
  deps: { workers: WorkerRepository; audit: AuditRepository },
  input: unknown,
  actorId: number,
) {
  const data = workerBirthDateSchema.parse(input);
  const worker = await deps.workers.findById(data.workerId);
  if (!worker) throw new WorkerNotFoundError();
  if (worker.birthDate === data.birthDate) return;

  await deps.workers.updateBirthDate(worker.id, data.birthDate);
  await deps.audit.record({
    type: "worker_birth_date_updated",
    actorId,
    workerId: worker.id,
    payload: { from: worker.birthDate, to: data.birthDate },
    occurredAt: new Date(),
  });
}

// Admin corrects a worker's DNI, name, company or birth date. A changed name
// or DNI is no longer the one RENIEC gave: it is marked as typed by hand, so
// "Consultar RENIEC" can check it again.
export async function updateWorkerUseCase(
  deps: { workers: WorkerRepository; audit: AuditRepository },
  input: unknown,
  actorId: number,
) {
  const data = workerUpdateSchema.parse(input);
  const worker = await deps.workers.findById(data.workerId);
  if (!worker) throw new WorkerNotFoundError();

  if (data.dni !== worker.dni) {
    const owner = await deps.workers.findByDni(data.dni);
    if (owner && owner.id !== worker.id) {
      throw new ValidationError("Ese DNI ya está registrado en otro trabajador.");
    }
  }

  const before = {
    dni: worker.dni,
    fullName: worker.fullName,
    company: worker.company,
    birthDate: worker.birthDate,
    badgePhotoKey: worker.badgePhotoKey,
  };
  const after = {
    dni: data.dni,
    fullName: data.fullName,
    company: data.company,
    birthDate: data.birthDate,
    badgePhotoKey: data.badgePhotoKey ?? worker.badgePhotoKey,
  };
  const changed = (Object.keys(after) as (keyof typeof after)[]).filter(
    (key) => before[key] !== after[key],
  );
  if (changed.length === 0) return;

  const identityChanged = changed.includes("dni") || changed.includes("fullName");
  await deps.workers.update(worker.id, {
    ...after,
    nameSource: identityChanged ? "manual" : worker.nameSource,
  });
  await deps.audit.record({
    type: "worker_updated",
    actorId,
    workerId: worker.id,
    payload: {
      from: Object.fromEntries(changed.map((key) => [key, before[key]])),
      to: Object.fromEntries(changed.map((key) => [key, after[key]])),
    },
    occurredAt: new Date(),
  });
}
