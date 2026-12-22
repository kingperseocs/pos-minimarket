import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import type { AuditFlag } from "@/domain/entities/audit";
import type { Sale, SaleRecord } from "@/domain/entities/sale";
import { formatProformaNumber, type NewSaleDocument } from "@/domain/entities/sale-document";
import { seriesFor } from "@/domain/services/e-invoice";
import type { SaleRepository } from "@/domain/repositories/sale-repository";
import { db } from "@/infrastructure/db/client";
import {
  auditEvents,
  eInvoicingSettings,
  loyaltyLedger,
  products,
  saleDocuments,
  saleItems,
  sales,
  workers,
} from "@/infrastructure/db/schema";
import { moveStockForSale } from "./stock-ledger";

type SaleRow = typeof sales.$inferSelect & {
  cashier: { name: string } | null;
  courtesyApprover: { name: string } | null;
  worker: { fullName: string; dni: string } | null;
  promoDiscount: { name: string } | null;
  items: (typeof saleItems.$inferSelect)[];
};

function toSale(row: SaleRow): Sale {
  return {
    id: row.id,
    uuid: row.uuid,
    cashierId: row.cashierId,
    cashierName: row.cashier?.name,
    status: row.status,
    paymentType: row.paymentType,
    subtotal: Number(row.subtotal),
    discountTotal: Number(row.discountTotal),
    giftTotal: Number(row.giftTotal),
    courtesyApprovedByName: row.courtesyApprover?.name ?? null,
    rounding: Number(row.roundingAmount),
    total: Number(row.total),
    workerId: row.workerId,
    workerName: row.worker?.fullName ?? null,
    workerDni: row.worker?.dni ?? null,
    workerVerification: row.workerVerification,
    pointsEarned: row.pointsEarned,
    pointsRedeemed: row.pointsRedeemed,
    redeemTotal: Number(row.redeemTotal),
    auditFlags: row.auditFlags as AuditFlag[],
    promoDiscountId: row.promoDiscountId,
    promoDiscountName: row.promoDiscount?.name ?? null,
    promoDiscountPercent: row.promoDiscountPercent,
    clientCreatedAt: row.clientCreatedAt,
    syncedAt: row.syncedAt,
    createdAt: row.createdAt,
    items: row.items.map((item) => ({
      id: item.id,
      saleId: item.saleId,
      productId: item.productId,
      productName: item.productName,
      unitPrice: Number(item.unitPrice),
      quantity: item.quantity,
      lineTotal: Number(item.lineTotal),
      discountUnitAmount: Number(item.discountUnitAmount),
      discountAmount: Number(item.discountAmount),
      isGift: item.isGift,
      captureSource: item.captureSource,
      promoDiscountId: item.promoDiscountId,
      promoDiscountPercent: item.promoDiscountPercent,
      unitCost: item.unitCost === null ? null : Number(item.unitCost),
    })),
  };
}

const withRelations = {
  cashier: { columns: { name: true } },
  courtesyApprover: { columns: { name: true } },
  worker: { columns: { fullName: true, dni: true } },
  promoDiscount: { columns: { name: true } },
  items: true,
} as const;

export class DrizzleSaleRepository implements SaleRepository {
  // Amounts arrive already re-priced and audited by createSaleUseCase.
  async insertWithItems(record: SaleRecord, document?: NewSaleDocument) {
    const inserted = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(sales)
        .values({
          uuid: record.uuid,
          shiftUuid: record.shiftUuid,
          cashierId: record.cashierId,
          paymentType: record.paymentType,
          subtotal: record.subtotal.toFixed(2),
          discountTotal: record.discountTotal.toFixed(2),
          giftTotal: record.giftTotal.toFixed(2),
          roundingAmount: record.rounding.toFixed(2),
          total: record.total.toFixed(2),
          workerId: record.workerId,
          policyId: record.policyId,
          workerVerification: record.workerVerification,
          pointsEarned: record.pointsEarned,
          pointsRedeemed: record.pointsRedeemed,
          redeemTotal: record.redeemTotal.toFixed(2),
          auditFlags: record.auditFlags,
          promoDiscountId: record.promoDiscountId,
          promoDiscountPercent: record.promoDiscountPercent,
          clientCreatedAt: new Date(record.clientCreatedAt),
          syncedAt: new Date(),
        })
        .onConflictDoNothing({ target: sales.uuid })
        .returning({ id: sales.id });

      // Already synced previously (retry) — skip items, points and stock too.
      if (!row) return null;
      const saleId = row.id;

      const catalogRows = await tx
        .select({
          id: products.id,
          name: products.name,
          trackStock: products.trackStock,
          priceCost: products.priceCost,
        })
        .from(products)
        .where(
          inArray(
            products.id,
            record.items.map((item) => item.productId),
          ),
        );
      const catalog = new Map(catalogRows.map((p) => [p.id, p]));

      await tx.insert(saleItems).values(
        record.items.map((item) => ({
          saleId,
          productId: item.productId,
          productName: item.productName,
          unitPrice: item.unitPrice.toFixed(2),
          quantity: item.quantity,
          lineTotal: item.lineTotal.toFixed(2),
          discountUnitAmount: (item.discountUnitAmount ?? 0).toFixed(2),
          discountAmount: (item.discountAmount ?? 0).toFixed(2),
          isGift: item.isGift ?? false,
          unitCost: catalog.get(item.productId)?.priceCost ?? null,
          captureSource: item.captureSource ?? null,
          promoDiscountId: item.promoDiscountId ?? null,
          promoDiscountPercent: item.promoDiscountPercent ?? 0,
        })),
      );

      // A product charged with another percentage than the sale's: who
      // changed it (the cashier), on which product, from what to what.
      const changed = record.items.filter(
        (item) =>
          (item.discountAmount ?? 0) > 0 &&
          item.promoDiscountId != null &&
          item.promoDiscountId !== record.promoDiscountId,
      );
      if (changed.length > 0) {
        await tx.insert(auditEvents).values(
          changed.map((item) => ({
            type: "worker_discount_line_changed",
            actorId: record.cashierId,
            workerId: record.workerId,
            saleUuid: record.uuid,
            payload: {
              saleId,
              productId: item.productId,
              productName: item.productName,
              fromPercent: record.promoDiscountPercent,
              toPercent: item.promoDiscountPercent ?? 0,
              discountAmount: item.discountAmount ?? 0,
            },
            occurredAt: new Date(record.clientCreatedAt),
          })),
        );
      }

      await moveStockForSale(tx, record, saleId, catalog);

      if (document) {
        // The series in force when the sale reached the server.
        const [settings] = await tx
          .select({
            boletaSeries: eInvoicingSettings.boletaSeries,
            facturaSeries: eInvoicingSettings.facturaSeries,
            proformaSeries: eInvoicingSettings.proformaSeries,
          })
          .from(eInvoicingSettings)
          .where(eq(eInvoicingSettings.id, 1));
        const series = seriesFor(
          document.docType,
          settings ?? { boletaSeries: "B001", facturaSeries: "F001", proformaSeries: "P001" },
        );
        // A proforma is numbered here, in the sale's transaction: the lock
        // makes two tills syncing at once take consecutive numbers.
        let proformaNumber: string | null = null;
        if (document.docType === "proforma") {
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"proforma:" + series}))`);
          const [last] = await tx
            .select({
              max: sql<number>`coalesce(max(split_part(${saleDocuments.number}, '-', 2)::int), 0)`,
            })
            .from(saleDocuments)
            .where(and(eq(saleDocuments.docType, "proforma"), eq(saleDocuments.series, series)));
          proformaNumber = formatProformaNumber(series, Number(last?.max ?? 0) + 1);
        }
        await tx.insert(saleDocuments).values({
          saleId,
          saleUuid: record.uuid,
          docType: document.docType,
          series,
          number: proformaNumber,
          issuedAt: proformaNumber ? sql`now()` : null,
          customerDocType: document.customerDocType,
          customerDocNumber: document.customerDocNumber,
          customerName: document.customerName,
          customerAddress: document.customerAddress,
          status: document.status,
          reviewReasons: document.reviewReasons,
          idempotencyKey: document.idempotencyKey,
        });
      }

      if (record.workerId) {
        // Redeemed points leave even if the balance goes negative: the
        // money was already taken off at the till (flagged POINTS_OVERDRAWN).
        const movements = [
          { points: record.pointsEarned, type: "earn" as const },
          { points: -record.pointsRedeemed, type: "redeem" as const },
        ].filter((m) => m.points !== 0);
        if (movements.length > 0) {
          await tx.insert(loyaltyLedger).values(
            movements.map((m) => ({
              workerId: record.workerId!,
              saleId,
              points: m.points,
              type: m.type,
            })),
          );
          const delta = record.pointsEarned - record.pointsRedeemed;
          await tx
            .update(workers)
            .set({ pointsBalance: sql`${workers.pointsBalance} + ${delta}` })
            .where(eq(workers.id, record.workerId));
        }
      }

      return saleId;
    });

    if (inserted !== null) {
      return { id: inserted, uuid: record.uuid, total: record.total, inserted: true };
    }
    const [existing] = await db
      .select({ id: sales.id, total: sales.total })
      .from(sales)
      .where(eq(sales.uuid, record.uuid))
      .limit(1);
    return {
      id: existing.id,
      uuid: record.uuid,
      total: Number(existing.total),
      inserted: false,
    };
  }

  async existsByUuid(uuid: string) {
    const [row] = await db
      .select({ id: sales.id })
      .from(sales)
      .where(eq(sales.uuid, uuid))
      .limit(1);
    return row !== undefined;
  }

  async findByDateRange(from: Date, to: Date): Promise<Sale[]> {
    const rows = await db.query.sales.findMany({
      where: and(
        gte(sales.clientCreatedAt, from),
        lte(sales.clientCreatedAt, to),
      ),
      orderBy: desc(sales.clientCreatedAt),
      with: withRelations,
    });

    return rows.map(toSale);
  }

  async findById(id: number): Promise<Sale | null> {
    const row = await db.query.sales.findFirst({
      where: eq(sales.id, id),
      with: withRelations,
    });

    return row ? toSale(row) : null;
  }
}
