import { and, count, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import type {
  AuditEvent,
  AuditEventInput,
  AuditEventType,
  AuditFlag,
  CashierAuditSummary,
} from "@/domain/entities/audit";
import type { AuditRepository } from "@/domain/repositories/audit-repository";
import { db } from "@/infrastructure/db/client";
import { auditEvents, sales, users, workers } from "@/infrastructure/db/schema";
import { requestIp } from "@/infrastructure/http/request-ip";

// OFFLINE_VERIFIED alone is informative, not suspicious: a sale "is flagged"
// only if it has any other flag.
const isFlagged = sql`cardinality(array_remove(${sales.auditFlags}, 'OFFLINE_VERIFIED')) > 0`;

async function toRow(event: AuditEventInput) {
  return {
    ip: event.ip !== undefined ? event.ip : await requestIp(),
    type: event.type,
    actorId: event.actorId,
    workerId: event.workerId ?? null,
    saleUuid: event.saleUuid ?? null,
    payload: event.payload ?? {},
    occurredAt: event.occurredAt,
  };
}

// The columns every audit list shows: the event, who did it, which worker.
const eventColumns = {
  event: auditEvents,
  actorName: users.name,
  workerName: workers.fullName,
  workerDni: workers.dni,
  workerCompany: workers.company,
  actorRole: users.role,
};

type EventRow = {
  event: typeof auditEvents.$inferSelect;
  actorName: string | null;
  workerName: string | null;
  workerDni: string | null;
  workerCompany: string | null;
  actorRole: string | null;
};

function toEvent({ event, actorName, actorRole, workerName, workerDni, workerCompany }: EventRow): AuditEvent {
  return {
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
    ip: event.ip,
    occurredAt: event.occurredAt,
    createdAt: event.createdAt,
  };
}

export class DrizzleAuditRepository implements AuditRepository {
  async record(event: AuditEventInput) {
    await db.insert(auditEvents).values(await toRow(event));
  }

  async recordWithUuid(uuid: string, event: AuditEventInput) {
    await db
      .insert(auditEvents)
      .values({ uuid, ...(await toRow(event)) })
      .onConflictDoNothing({ target: auditEvents.uuid });
  }

  async listEvents(filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    limit: number;
  }) {
    const rows = await db
      .select(eventColumns)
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

    return rows.map(toEvent);
  }

  async pageEvents(filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    search?: string;
    searchTypes?: AuditEventType[];
    offset: number;
    limit: number;
  }) {
    let searchCondition: SQL | undefined;
    if (filter.search) {
      // The text is matched literally: % and _ are not wildcards here.
      const escaped = filter.search.replace(/[\\%_]/g, (c) => "\\" + c);
      const pattern = `%${escaped}%`;
      searchCondition = or(
        ilike(users.name, pattern),
        ilike(users.username, pattern),
        ilike(workers.fullName, pattern),
        ilike(workers.dni, pattern),
        ilike(auditEvents.ip, pattern),
        ilike(sql`${auditEvents.payload}::text`, pattern),
        filter.searchTypes?.length ? inArray(auditEvents.type, filter.searchTypes) : undefined,
      );
    }
    const where = and(
      gte(auditEvents.occurredAt, filter.from),
      lte(auditEvents.occurredAt, filter.to),
      filter.types ? inArray(auditEvents.type, filter.types.length ? filter.types : ["-"]) : undefined,
      searchCondition,
    );

    const [rows, [{ total }]] = await Promise.all([
      db
        .select(eventColumns)
        .from(auditEvents)
        .leftJoin(users, eq(auditEvents.actorId, users.id))
        .leftJoin(workers, eq(auditEvents.workerId, workers.id))
        .where(where)
        .orderBy(desc(auditEvents.occurredAt), desc(auditEvents.id))
        .offset(filter.offset)
        .limit(filter.limit),
      db
        .select({ total: count() })
        .from(auditEvents)
        .leftJoin(users, eq(auditEvents.actorId, users.id))
        .leftJoin(workers, eq(auditEvents.workerId, workers.id))
        .where(where),
    ]);
    return { rows: rows.map(toEvent), total };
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
