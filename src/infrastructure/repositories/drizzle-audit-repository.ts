import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type {
  AuditEventInput,
  AuditEventType,
  AuditFlag,
  CashierAuditSummary,
} from "@/domain/entities/audit";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import { db } from "@/infrastructure/db/client";
import { auditEvents, sales, users, workers } from "@/infrastructure/db/schema";

// OFFLINE_VERIFIED alone is informative, not suspicious: a sale "is flagged"
// only if it has any other flag.
const isFlagged = sql`cardinality(array_remove(${sales.auditFlags}, 'OFFLINE_VERIFIED')) > 0`;

function toRow(event: AuditEventInput) {
  return {
    type: event.type,
    actorId: event.actorId,
    workerId: event.workerId ?? null,
    saleUuid: event.saleUuid ?? null,
    payload: event.payload ?? {},
    occurredAt: event.occurredAt,
  };
}

export class DrizzleAuditRepository implements AuditRepository {
  async record(event: AuditEventInput) {
    await db.insert(auditEvents).values(toRow(event));
  }

  async recordWithUuid(uuid: string, event: AuditEventInput) {
    await db
      .insert(auditEvents)
      .values({ uuid, ...toRow(event) })
      .onConflictDoNothing({ target: auditEvents.uuid });
  }

  async listEvents(filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    limit: number;
  }) {
    const rows = await db
      .select({
        event: auditEvents,
        actorName: users.name,
        workerName: workers.fullName,
        workerDni: workers.dni,
        workerCompany: workers.company,
        actorRole: users.role,
      })
      .from(auditEvents)
      .leftJoin(users, eq(auditEvents.actorId, users.id))
      .leftJoin(workers, eq(auditEvents.workerId, workers.id))
      .where(
        and(
          gte(auditEvents.occurredAt, filter.from),
          lte(auditEvents.occurredAt, filter.to),
          filter.types?.length ? inArray(auditEvents.type, filter.types) : undefined,
        ),
      )
      .orderBy(desc(auditEvents.occurredAt))
      .limit(filter.limit);

    return rows.map(({ event, actorName, actorRole, workerName, workerDni, workerCompany }) => ({
      id: event.id,
      type: event.type as AuditEventType,
      actorId: event.actorId,
      actorName,
      workerId: event.workerId,
      workerName,
      workerDni,
      workerCompany,
      actorRole,
      saleUuid: event.saleUuid,
      payload: event.payload,
      occurredAt: event.occurredAt,
      createdAt: event.createdAt,
    }));
  }

  async countStatementFailuresSince(workerId: number, since: Date) {
    const [row] = await db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.workerId, workerId),
          eq(auditEvents.type, "worker_statement_failed"),
          gte(auditEvents.occurredAt, since),
        ),
      );
    return row?.total ?? 0;
  }

  async cashierSummary(from: Date, to: Date): Promise<CashierAuditSummary[]> {
    const rows = await db
      .select({
        cashierId: sales.cashierId,
        cashierName: users.name,
        sales: sql<number>`count(*)`.mapWith(Number),
        discountedSales: sql<number>`count(*) filter (where ${sales.discountTotal} > 0)`.mapWith(
          Number,
        ),
        discountTotal: sql<string>`coalesce(sum(${sales.discountTotal}), 0)`,
        giftSales: sql<number>`count(*) filter (where ${sales.giftTotal} > 0)`.mapWith(Number),
        giftTotal: sql<string>`coalesce(sum(${sales.giftTotal}), 0)`,
        flaggedSales: sql<number>`count(*) filter (where ${isFlagged})`.mapWith(Number),
      })
      .from(sales)
      .innerJoin(users, eq(sales.cashierId, users.id))
      .where(and(gte(sales.clientCreatedAt, from), lte(sales.clientCreatedAt, to)))
      .groupBy(sales.cashierId, users.name);

    return rows
      .map((row) => ({
        ...row,
        discountTotal: Number(row.discountTotal),
        giftTotal: Number(row.giftTotal),
      }))
      .sort((a, b) => b.sales - a.sales);
  }

  async flaggedSales(from: Date, to: Date) {
    const rows = await db
      .select({
        saleId: sales.id,
        clientCreatedAt: sales.clientCreatedAt,
        cashierName: users.name,
        workerName: workers.fullName,
        workerDni: workers.dni,
        subtotal: sales.subtotal,
        discountTotal: sales.discountTotal,
        total: sales.total,
        auditFlags: sales.auditFlags,
      })
      .from(sales)
      .innerJoin(users, eq(sales.cashierId, users.id))
      .leftJoin(workers, eq(sales.workerId, workers.id))
      .where(
        and(gte(sales.clientCreatedAt, from), lte(sales.clientCreatedAt, to), isFlagged),
      )
      .orderBy(desc(sales.clientCreatedAt))
      .limit(200);

    return rows.map((row) => ({
      ...row,
      subtotal: Number(row.subtotal),
      discountTotal: Number(row.discountTotal),
      total: Number(row.total),
      auditFlags: row.auditFlags as AuditFlag[],
    }));
  }
}
