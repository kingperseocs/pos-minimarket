import type {
  AuditEvent,
  AuditEventInput,
  AuditEventType,
  CashierAuditSummary,
  FlaggedSale,
} from "../entities/audit";

export interface AuditRepository {
  record(event: AuditEventInput): Promise<void>;
  // Idempotent by the client uuid: events queued offline may be sent more
  // than once.
  recordWithUuid(uuid: string, event: AuditEventInput): Promise<void>;
  listEvents(filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    limit: number;
  }): Promise<AuditEvent[]>;
  // One page of the audit log, with how many events match in total.
  // `search` looks in names, DNI, IP and the payload; `searchTypes` are the
  // event types whose label contains the same text.
  pageEvents(filter: {
    from: Date;
    to: Date;
    types?: AuditEventType[];
    search?: string;
    searchTypes?: AuditEventType[];
    offset: number;
    limit: number;
  }): Promise<{ rows: AuditEvent[]; total: number }>;
  // Failed "Mis puntos" logins for a worker since the given time (lockout).
  countStatementFailuresSince(workerId: number, since: Date): Promise<number>;
  cashierSummary(from: Date, to: Date): Promise<CashierAuditSummary[]>;
  flaggedSales(from: Date, to: Date): Promise<FlaggedSale[]>;
}
