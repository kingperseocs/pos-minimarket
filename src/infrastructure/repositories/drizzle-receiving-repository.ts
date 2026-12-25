import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type {
  GoodsReceipt,
  NewGoodsReceipt,
  NewReception,
  ReceiptInvoice,
  NewStockTransfer,
  ReceiptDiscrepancy,
  ReceiptDocType,
  NewTransferRequest,
  StockTransfer,
  TransferReceipt,
  TransferRequest,
  TransferRequestStatus,
  TransferShortageResolution,
  TransferStatus,
} from "@/domain/entities/receiving";
import { ValidationError } from "@/domain/errors";
import {
  checkTransfer,
  costAfterInvoice,
  type DiscrepancyResolution,
  invoiceGap,
  round4,
  weightedAverageCost,
} from "@/domain/services/receiving";
import { checkTransferReceipt, lotsReceived, transferTravels } from "@/domain/services/transfer-receipt";
import { highestPriority } from "@/domain/services/transfer-request";
import type {
  ReceiptPaymentUpdate,
  ReceivingRepository,
} from "@/domain/repositories/receiving-repository";
import { db } from "@/infrastructure/db/client";
import {
  goodsReceiptItems,
  goodsReceipts,
  locations,
  productPresentations,
  products,
  receiptDiscrepancies,
  stockLevels,
  stockMovements,
  stockTransferItems,
  stockTransferLots,
  stockTransfers,
  suppliers,
  transferRequestItems,
  transferRequests,
  users,
  categories,
} from "@/infrastructure/db/schema";
import {
  addToLot,
  consumeLots,
  findLocationId,
  recordMovement,
  type Tx,
} from "./stock-ledger";

async function requireLocation(tx: Tx, kind: "warehouse" | "store") {
  const id = await findLocationId(tx, kind);
  if (!id) {
    throw new ValidationError(
      kind === "warehouse" ? "Almacén-Home no está configurado" : "Corpac-Hco no está configurado",
    );
  }
  return id;
}

// Units of the product across every location, before this receipt.
async function unitsOnHand(tx: Tx, productId: number) {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${stockLevels.quantity}), 0)`.mapWith(Number) })
    .from(stockLevels)
    .where(eq(stockLevels.productId, productId));
  return row?.total ?? 0;
}

export class DrizzleReceivingRepository implements ReceivingRepository {
  async createReceipt(data: NewGoodsReceipt) {
    return db.transaction(async (tx) => {
      const warehouseId = await requireLocation(tx, "warehouse");
      const now = new Date();

      const [receipt] = await tx
        .insert(goodsReceipts)
        .values({
          supplierId: data.supplierId,
          locationId: warehouseId,
          docType: data.docType,
          docNumber: data.docNumber,
          total: data.total.toFixed(2),
          note: data.note,
          createdBy: data.actorId,
          receivedAt: now,
          dueDate: data.dueDate,
          invoicedAt: now,
          invoicedBy: data.actorId,
        })
        .returning({ id: goodsReceipts.id, uuid: goodsReceipts.uuid });

      const items = await tx
        .insert(goodsReceiptItems)
        .values(
        data.lines.map((line) => ({
          receiptId: receipt.id,
          productId: line.productId,
          presentationId: line.presentationId,
          quantity: line.quantity,
          units: line.units,
          receivedUnits: line.receivedUnits,
          lineTotal: line.lineTotal.toFixed(2),
          listTotal: line.listTotal === null ? null : line.listTotal.toFixed(2),
          discountPercent: line.discountPercent.toFixed(2),
          unitCost: line.unitCost.toFixed(4),
          isBonus: line.isBonus,
          expiresAt: line.expiresAt,
          captureSource: line.captureSource,
        })),
        )
        .returning({ id: goodsReceiptItems.id });

      // What didn't match the invoice waits for the admin to resolve it.
      const gaps = data.lines.flatMap((line, index) => {
        const units = line.receivedUnits - line.units;
        if (units === 0) return [];
        return [
          {
            receiptId: receipt.id,
            receiptItemId: items[index].id,
            productId: line.productId,
            units,
            amount: (Math.abs(units) * line.unitCost).toFixed(2),
          },
        ];
      });
      if (gaps.length > 0) await tx.insert(receiptDiscrepancies).values(gaps);

      // One Kardex movement per product (its lines may differ in date,
      // presentation or bonus), then its lots and its new average cost.
      const productIds = [...new Set(data.lines.map((line) => line.productId))];
      for (const productId of productIds) {
        const lines = data.lines.filter((line) => line.productId === productId);
        // Stock and average cost follow what arrived; missing units are a
        // claim to the supplier (receipt_discrepancies), not stock.
        const units = lines.reduce((sum, line) => sum + line.receivedUnits, 0);
        const cost = lines.reduce(
          (sum, line) => sum + line.unitCost * line.receivedUnits,
          0,
        );
        if (units === 0) continue;

        const [product] = await tx
          .select({ priceCost: products.priceCost })
          .from(products)
          .where(eq(products.id, productId))
          .for("update");
        const newCost = weightedAverageCost({
          currentUnits: await unitsOnHand(tx, productId),
          currentCost: product.priceCost === null ? null : Number(product.priceCost),
          inUnits: units,
          inTotal: cost,
        });

        await recordMovement(tx, {
          productId,
          locationId: warehouseId,
          qtyDelta: units,
          type: "purchase_receipt",
          refId: receipt.uuid,
          unitCost: round4(cost / units).toFixed(4),
          note: data.docNumber,
          actorId: data.actorId,
          occurredAt: now,
        });

        for (const line of lines) {
          if (line.expiresAt && line.receivedUnits > 0) {
            await addToLot(tx, productId, warehouseId, line.expiresAt, line.receivedUnits);
          }
        }

        await tx
          .update(products)
          .set({
            priceCost: newCost === null ? null : newCost.toFixed(4),
            trackStock: true,
            updatedAt: now,
          })
          .where(eq(products.id, productId));
      }


      return { id: receipt.id };
    });
  }

  async createReception(data: NewReception) {
    return db.transaction(async (tx) => {
      const warehouseId = await requireLocation(tx, "warehouse");

      const [receipt] = await tx
        .insert(goodsReceipts)
        .values({
          ...(data.uuid ? { uuid: data.uuid } : {}),
          supplierId: data.supplierId,
          locationId: warehouseId,
          total: null,
          note: data.note,
          createdBy: data.actorId,
          receivedAt: data.receivedAt,
          invoiceStatus: "pending",
          invoicePhotoUrl: data.invoicePhotoUrl,
        })
        // Two sends of the same reception at once: the second waits here and
        // then finds it done.
        .onConflictDoNothing({ target: goodsReceipts.uuid })
        .returning({ id: goodsReceipts.id, uuid: goodsReceipts.uuid });
      if (!receipt) {
        const [existing] = await tx
          .select({ id: goodsReceipts.id })
          .from(goodsReceipts)
          .where(eq(goodsReceipts.uuid, data.uuid!));
        return { id: existing.id, duplicate: true };
      }

      // Until the invoice says otherwise, what was counted is what is billed.
      await tx.insert(goodsReceiptItems).values(
        data.lines.map((line) => ({
          receiptId: receipt.id,
          productId: line.productId,
          presentationId: line.presentationId,
          quantity: line.quantity,
          units: line.receivedUnits,
          receivedUnits: line.receivedUnits,
          lineTotal: null,
          unitCost: null,
          expiresAt: line.expiresAt,
          captureSource: line.captureSource,
        })),
      );

      // Stock and lots now, so the store can sell it; the cost waits.
      const productIds = [...new Set(data.lines.map((line) => line.productId))];
      for (const productId of productIds) {
        const lines = data.lines.filter((line) => line.productId === productId);
        const units = lines.reduce((sum, line) => sum + line.receivedUnits, 0);
        if (units === 0) continue;
        await recordMovement(tx, {
          productId,
          locationId: warehouseId,
          qtyDelta: units,
          type: "purchase_receipt",
          refId: receipt.uuid,
          unitCost: null,
          note: "Recepción sin factura",
          actorId: data.actorId,
          occurredAt: data.receivedAt,
        });
        for (const line of lines) {
          if (line.expiresAt && line.receivedUnits > 0) {
            await addToLot(tx, productId, warehouseId, line.expiresAt, line.receivedUnits);
          }
        }
        await tx
          .update(products)
          .set({ trackStock: true, updatedAt: new Date() })
          .where(eq(products.id, productId));
      }

      return { id: receipt.id, duplicate: false };
    });
  }

  async findReceiptIdByUuid(uuid: string) {
    const [row] = await db
      .select({ id: goodsReceipts.id })
      .from(goodsReceipts)
      .where(eq(goodsReceipts.uuid, uuid))
      .limit(1);
    return row?.id ?? null;
  }

  async findReceiptForInvoice(id: number) {
    const [row] = await db
      .select({
        receipt: goodsReceipts,
        supplierName: sql<string | null>`coalesce(${suppliers.tradeName}, ${suppliers.businessName})`,
        createdByName: users.name,
      })
      .from(goodsReceipts)
      .leftJoin(suppliers, eq(suppliers.id, goodsReceipts.supplierId))
      .leftJoin(users, eq(users.id, goodsReceipts.createdBy))
      .where(eq(goodsReceipts.id, id))
      .limit(1);
    if (!row) return null;

    const lines = await db
      .select({
        itemId: goodsReceiptItems.id,
        productId: goodsReceiptItems.productId,
        productName: products.name,
        presentationId: goodsReceiptItems.presentationId,
        presentationName: productPresentations.name,
        supplierCode: productPresentations.supplierCode,
        unitsTotal: productPresentations.unitsTotal,
        quantity: goodsReceiptItems.quantity,
        receivedUnits: goodsReceiptItems.receivedUnits,
        expiresAt: goodsReceiptItems.expiresAt,
        priceSale: products.priceSale,
      })
      .from(goodsReceiptItems)
      .innerJoin(products, eq(products.id, goodsReceiptItems.productId))
      .leftJoin(
        productPresentations,
        eq(productPresentations.id, goodsReceiptItems.presentationId),
      )
      .where(eq(goodsReceiptItems.receiptId, id))
      .orderBy(goodsReceiptItems.id);

    const { receipt } = row;
    return {
      id: receipt.id,
      supplierId: receipt.supplierId,
      supplierName: row.supplierName,
      receivedAt: receipt.receivedAt,
      createdByName: row.createdByName,
      note: receipt.note,
      invoiceStatus: receipt.invoiceStatus,
      invoicePhotoUrl: receipt.invoicePhotoUrl,
      lines: lines.map(({ unitsTotal, priceSale, ...line }) => ({
        ...line,
        unitsPerPresentation: unitsTotal ?? 1,
        priceSale: Number(priceSale),
      })),
    };
  }

  async applyInvoice(data: ReceiptInvoice) {
    return db.transaction(async (tx) => {
      const [receipt] = await tx
        .select({
          uuid: goodsReceipts.uuid,
          invoiceStatus: goodsReceipts.invoiceStatus,
        })
        .from(goodsReceipts)
        .where(eq(goodsReceipts.id, data.receiptId))
        .for("update");
      if (!receipt) throw new ValidationError("El ingreso no existe");
      if (receipt.invoiceStatus === "registered") {
        throw new ValidationError(`La factura del ingreso #${data.receiptId} ya fue registrada`);
      }

      // The received lines get what the invoice says; lines invoiced that
      // never arrived are added with nothing received.
      const itemIds: number[] = [];
      for (const line of data.lines) {
        const values = {
          quantity: line.quantity,
          units: line.units,
          lineTotal: line.lineTotal.toFixed(2),
          listTotal: line.listTotal === null ? null : line.listTotal.toFixed(2),
          discountPercent: line.discountPercent.toFixed(2),
          unitCost: line.unitCost.toFixed(4),
          isBonus: line.isBonus,
        };
        if (line.itemId !== null) {
          await tx
            .update(goodsReceiptItems)
            .set(values)
            .where(
              and(
                eq(goodsReceiptItems.id, line.itemId),
                eq(goodsReceiptItems.receiptId, data.receiptId),
              ),
            );
          itemIds.push(line.itemId);
        } else {
          const [item] = await tx
            .insert(goodsReceiptItems)
            .values({
              ...values,
              receiptId: data.receiptId,
              productId: line.productId,
              presentationId: line.presentationId,
              receivedUnits: 0,
            })
            .returning({ id: goodsReceiptItems.id });
          itemIds.push(item.id);
        }
      }

      const gaps = data.lines.flatMap((line, index) => {
        const gap = invoiceGap(line);
        return gap
          ? [
              {
                receiptId: data.receiptId,
                receiptItemId: itemIds[index],
                productId: line.productId,
                units: gap.units,
                amount: gap.amount.toFixed(2),
              },
            ]
          : [];
      });
      if (gaps.length > 0) await tx.insert(receiptDiscrepancies).values(gaps);

      // The cost of what arrived: on its Kardex movement and in the
      // product's weighted average.
      const productIds = [...new Set(data.lines.map((line) => line.productId))];
      for (const productId of productIds) {
        const lines = data.lines.filter((line) => line.productId === productId);
        const units = lines.reduce((sum, line) => sum + line.receivedUnits, 0);
        if (units === 0) continue;
        const cost = lines.reduce((sum, line) => sum + line.unitCost * line.receivedUnits, 0);

        const [product] = await tx
          .select({ priceCost: products.priceCost })
          .from(products)
          .where(eq(products.id, productId))
          .for("update");
        const newCost = costAfterInvoice({
          currentCost: product.priceCost === null ? null : Number(product.priceCost),
          onHand: await unitsOnHand(tx, productId),
          receivedUnits: units,
          receivedTotal: cost,
        });

        await tx
          .update(stockMovements)
          .set({ unitCost: round4(cost / units).toFixed(4), note: data.docNumber })
          .where(
            and(
              eq(stockMovements.type, "purchase_receipt"),
              eq(stockMovements.refId, receipt.uuid),
              eq(stockMovements.productId, productId),
            ),
          );
        await tx
          .update(products)
          .set({
            priceCost: newCost === null ? null : newCost.toFixed(4),
            updatedAt: data.at,
          })
          .where(eq(products.id, productId));
      }

      await tx
        .update(goodsReceipts)
        .set({
          docType: data.docType,
          docNumber: data.docNumber,
          total: data.total.toFixed(2),
          dueDate: data.dueDate,
          invoiceStatus: "registered",
          invoicedAt: data.at,
          invoicedBy: data.actorId,
        })
        .where(eq(goodsReceipts.id, data.receiptId));

      return { gaps: gaps.length };
    });
  }

  async productIdsBySupplier() {
    const rows = await db
      .selectDistinct({
        supplierId: goodsReceipts.supplierId,
        productId: goodsReceiptItems.productId,
      })
      .from(goodsReceiptItems)
      .innerJoin(goodsReceipts, eq(goodsReceipts.id, goodsReceiptItems.receiptId));
    const bySupplier: Record<number, number[]> = {};
    for (const row of rows) {
      if (row.supplierId === null) continue;
      (bySupplier[row.supplierId] ??= []).push(row.productId);
    }
    return bySupplier;
  }

  async countPendingInvoices() {
    const [row] = await db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(goodsReceipts)
      .where(eq(goodsReceipts.invoiceStatus, "pending"));
    return row?.total ?? 0;
  }

  async documentExists(
    supplierId: number | null,
    docType: ReceiptDocType,
    docNumber: string,
  ) {
    const [row] = await db
      .select({ id: goodsReceipts.id })
      .from(goodsReceipts)
      .where(
        and(
          supplierId === null
            ? isNull(goodsReceipts.supplierId)
            : eq(goodsReceipts.supplierId, supplierId),
          eq(goodsReceipts.docType, docType),
          eq(goodsReceipts.docNumber, docNumber),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async findReceiptPayment(id: number) {
    const [row] = await db
      .select({
        id: goodsReceipts.id,
        total: goodsReceipts.total,
        docNumber: goodsReceipts.docNumber,
        invoiceStatus: goodsReceipts.invoiceStatus,
        paymentStatus: goodsReceipts.paymentStatus,
        paidMethod: goodsReceipts.paidMethod,
      })
      .from(goodsReceipts)
      .where(eq(goodsReceipts.id, id))
      .limit(1);
    return row ? { ...row, total: row.total === null ? null : Number(row.total) } : null;
  }

  async setInvoicePhoto(id: number, url: string) {
    const rows = await db
      .update(goodsReceipts)
      .set({ invoicePhotoUrl: url })
      .where(and(eq(goodsReceipts.id, id), eq(goodsReceipts.invoiceStatus, "pending")))
      .returning({ id: goodsReceipts.id });
    return rows.length > 0;
  }

  async setReceiptPayment(data: ReceiptPaymentUpdate) {
    await db
      .update(goodsReceipts)
      .set(
        data.paid
          ? {
              paymentStatus: "paid",
              paidAt: data.at,
              paidMethod: data.method,
              paidBy: data.actorId,
              paymentNote: data.note,
            }
          : {
              paymentStatus: "pending",
              paidAt: null,
              paidMethod: null,
              paidBy: null,
              paymentNote: null,
            },
      )
      .where(eq(goodsReceipts.id, data.id));
  }

  async listReceipts(limit: number): Promise<GoodsReceipt[]> {
    const paidBy = alias(users, "paid_by");
    const rows = await db
      .select({
        receipt: goodsReceipts,
        supplierName: sql<string | null>`coalesce(${suppliers.tradeName}, ${suppliers.businessName})`,
        createdByName: users.name,
        paidByName: paidBy.name,
      })
      .from(goodsReceipts)
      .leftJoin(suppliers, eq(suppliers.id, goodsReceipts.supplierId))
      .leftJoin(users, eq(users.id, goodsReceipts.createdBy))
      .leftJoin(paidBy, eq(paidBy.id, goodsReceipts.paidBy))
      .orderBy(desc(goodsReceipts.receivedAt))
      .limit(limit);
    if (rows.length === 0) return [];

    const items = await db
      .select({
        receiptId: goodsReceiptItems.receiptId,
        productName: products.name,
        presentationName: productPresentations.name,
        quantity: goodsReceiptItems.quantity,
        units: goodsReceiptItems.units,
        receivedUnits: goodsReceiptItems.receivedUnits,
        lineTotal: goodsReceiptItems.lineTotal,
        listTotal: goodsReceiptItems.listTotal,
        discountPercent: goodsReceiptItems.discountPercent,
        isBonus: goodsReceiptItems.isBonus,
        expiresAt: goodsReceiptItems.expiresAt,
      })
      .from(goodsReceiptItems)
      .innerJoin(products, eq(products.id, goodsReceiptItems.productId))
      .leftJoin(
        productPresentations,
        eq(productPresentations.id, goodsReceiptItems.presentationId),
      )
      .where(
        inArray(
          goodsReceiptItems.receiptId,
          rows.map((row) => row.receipt.id),
        ),
      )
      .orderBy(goodsReceiptItems.id);

    return rows.map(({ receipt, supplierName, createdByName, paidByName }) => ({
      id: receipt.id,
      receivedAt: receipt.receivedAt,
      supplierName,
      docType: receipt.docType,
      docNumber: receipt.docNumber,
      total: receipt.total === null ? null : Number(receipt.total),
      note: receipt.note,
      createdByName,
      invoiceStatus: receipt.invoiceStatus,
      invoicePhotoUrl: receipt.invoicePhotoUrl,
      paymentStatus: receipt.paymentStatus,
      dueDate: receipt.dueDate,
      paidAt: receipt.paidAt,
      paidMethod: receipt.paidMethod,
      paidByName,
      paymentNote: receipt.paymentNote,
      lines: items
        .filter((item) => item.receiptId === receipt.id)
        .map(({ receiptId, lineTotal, listTotal, discountPercent, ...item }) => {
          void receiptId;
          return {
            ...item,
            lineTotal: lineTotal === null ? null : Number(lineTotal),
            listTotal: listTotal === null ? null : Number(listTotal),
            discountPercent: Number(discountPercent),
          };
        }),
    }));
  }

  async createTransfer(data: NewStockTransfer) {
    return db.transaction(async (tx) => {
      const fromId = await requireLocation(tx, "warehouse");
      // Checked again inside the transaction: it may have been deactivated.
      const [destination] = await tx
        .select({ id: locations.id, kind: locations.kind })
        .from(locations)
        .where(
          and(
            eq(locations.id, data.toLocationId),
            eq(locations.isActive, true),
            ne(locations.kind, "warehouse"),
          ),
        );
      if (!destination) throw new ValidationError("Elige un punto de venta activo");
      const toId = destination.id;
      // Fulfilling requests: all locked (in id order, so two dispatches
      // never wait on each other), so each is dispatched only once.
      const requestIds = [...new Set(data.requestIds ?? [])].sort((a, b) => a - b);
      if (requestIds.length > 0) {
        const requests = await tx
          .select({
            id: transferRequests.id,
            status: transferRequests.status,
            toLocationId: transferRequests.toLocationId,
          })
          .from(transferRequests)
          .where(inArray(transferRequests.id, requestIds))
          .orderBy(asc(transferRequests.id))
          .for("update");
        for (const id of requestIds) {
          const request = requests.find((r) => r.id === id);
          if (!request) throw new ValidationError(`El pedido #${id} no existe`);
          if (request.status !== "pending") {
            throw new ValidationError(
              request.status === "dispatched"
                ? `El pedido #${id} ya fue despachado`
                : `El pedido #${id} fue cancelado`,
            );
          }
          if (request.toLocationId !== toId) {
            throw new ValidationError(`El pedido #${id} es para otro punto de venta`);
          }
        }
      }
      // To the kiosk the units travel until the cashier receives them; a
      // vending machine has no cashier, so they arrive on dispatch.
      const travels = transferTravels(destination.kind);
      const now = new Date();

      const [transfer] = await tx
        .insert(stockTransfers)
        .values({
          fromLocationId: fromId,
          toLocationId: toId,
          note: data.note,
          createdBy: data.actorId,
          createdAt: now,
          status: travels ? "in_transit" : "received",
          receivedBy: travels ? null : data.actorId,
          receivedAt: travels ? null : now,
        })
        .returning({ id: stockTransfers.id, uuid: stockTransfers.uuid });

      for (const line of data.lines) {
        // Locked: two transfers at once can't both take the last units.
        const [level] = await tx
          .select({ quantity: stockLevels.quantity })
          .from(stockLevels)
          .where(
            and(
              eq(stockLevels.productId, line.productId),
              eq(stockLevels.locationId, fromId),
            ),
          )
          .for("update");
        checkTransfer(level?.quantity ?? 0, line.units);

        const movement = {
          productId: line.productId,
          refId: transfer.uuid,
          actorId: data.actorId,
          occurredAt: now,
        };
        await recordMovement(tx, {
          ...movement,
          locationId: fromId,
          qtyDelta: -line.units,
          type: "transfer_out",
        });
        if (!travels) {
          await recordMovement(tx, {
            ...movement,
            locationId: toId,
            qtyDelta: line.units,
            type: "transfer_in",
          });
        }

        const [item] = await tx
          .insert(stockTransferItems)
          .values({
            transferId: transfer.id,
            productId: line.productId,
            units: line.units,
            captureSource: line.captureSource,
            receivedUnits: travels ? null : line.units,
          })
          .returning({ id: stockTransferItems.id });

        // Dated lots leave with the units, soonest expiry first: straight
        // into the machine, or kept with the item until it is received.
        const taken = await consumeLots(tx, line.productId, fromId, line.units);
        for (const lot of taken) {
          if (travels) {
            await tx.insert(stockTransferLots).values({
              transferItemId: item.id,
              expiresAt: lot.expiresAt,
              quantity: lot.quantity,
            });
          } else {
            await addToLot(tx, line.productId, toId, lot.expiresAt, lot.quantity);
          }
        }
      }

      if (requestIds.length > 0) {
        await tx
          .update(transferRequests)
          .set({ status: "dispatched", transferId: transfer.id, closedBy: data.actorId, closedAt: now })
          .where(inArray(transferRequests.id, requestIds));
      }

      return { id: transfer.id, inTransit: travels };
    });
  }

  async receiveTransfer(data: TransferReceipt) {
    await db.transaction(async (tx) => {
      // Locked: the same transfer can't be received twice at once.
      const [transfer] = await tx
        .select({
          id: stockTransfers.id,
          uuid: stockTransfers.uuid,
          toLocationId: stockTransfers.toLocationId,
          status: stockTransfers.status,
        })
        .from(stockTransfers)
        .where(eq(stockTransfers.id, data.transferId))
        .for("update");
      if (!transfer) throw new ValidationError("El traslado no existe");
      if (transfer.status !== "in_transit") {
        throw new ValidationError("Este traslado ya fue recibido");
      }

      const items = await tx
        .select({
          itemId: stockTransferItems.id,
          productId: stockTransferItems.productId,
          productName: products.name,
          units: stockTransferItems.units,
        })
        .from(stockTransferItems)
        .innerJoin(products, eq(products.id, stockTransferItems.productId))
        .where(eq(stockTransferItems.transferId, transfer.id));
      const checked = checkTransferReceipt(items, data.lines);
      const travelled = await tx
        .select({
          id: stockTransferLots.id,
          itemId: stockTransferLots.transferItemId,
          expiresAt: stockTransferLots.expiresAt,
          quantity: stockTransferLots.quantity,
        })
        .from(stockTransferLots)
        .where(
          inArray(
            stockTransferLots.transferItemId,
            items.map((item) => item.itemId),
          ),
        );
      const now = new Date();

      for (const item of items) {
        const count = checked.lines.find((line) => line.itemId === item.itemId)!;
        if (count.receivedUnits > 0) {
          await recordMovement(tx, {
            productId: item.productId,
            refId: transfer.uuid,
            actorId: data.actorId,
            occurredAt: now,
            locationId: transfer.toLocationId,
            qtyDelta: count.receivedUnits,
            type: "transfer_in",
          });
        }
        const lots = travelled.filter((lot) => lot.itemId === item.itemId);
        const received = lotsReceived(lots, item.units - count.receivedUnits);
        for (const lot of received) {
          await addToLot(tx, item.productId, transfer.toLocationId, lot.expiresAt, lot.quantity);
        }
        const short = count.receivedUnits < item.units;
        await tx
          .update(stockTransferItems)
          .set({
            receivedUnits: count.receivedUnits,
            shortageReason: short ? count.reason : null,
            shortageStatus: short ? "open" : null,
          })
          .where(eq(stockTransferItems.id, item.itemId));
      }
      if (travelled.length > 0) {
        await tx.delete(stockTransferLots).where(
          inArray(
            stockTransferLots.id,
            travelled.map((lot) => lot.id),
          ),
        );
      }

      await tx
        .update(stockTransfers)
        .set({
          status: checked.status,
          receivedBy: data.actorId,
          receivedAt: now,
          receiveNote: data.note,
        })
        .where(eq(stockTransfers.id, transfer.id));
    });
  }

  async resolveTransferShortage(data: {
    itemId: number;
    status: TransferShortageResolution;
    actorId: number;
  }) {
    return db.transaction(async (tx) => {
      // Locked: a shortage is resolved once.
      const [item] = await tx
        .select({
          id: stockTransferItems.id,
          transferId: stockTransferItems.transferId,
          productId: stockTransferItems.productId,
          productName: products.name,
          units: stockTransferItems.units,
          receivedUnits: stockTransferItems.receivedUnits,
          shortageStatus: stockTransferItems.shortageStatus,
          transferUuid: stockTransfers.uuid,
          fromLocationId: stockTransfers.fromLocationId,
          toLocationId: stockTransfers.toLocationId,
        })
        .from(stockTransferItems)
        .innerJoin(stockTransfers, eq(stockTransfers.id, stockTransferItems.transferId))
        .innerJoin(products, eq(products.id, stockTransferItems.productId))
        .where(eq(stockTransferItems.id, data.itemId))
        .for("update", { of: stockTransferItems });
      if (!item) throw new ValidationError("El faltante no existe");
      if (item.shortageStatus !== "open") {
        throw new ValidationError("Este faltante ya fue resuelto");
      }
      const missing = item.units - (item.receivedUnits ?? item.units);
      if (missing <= 0) throw new ValidationError("Este producto llegó completo");

      // Lost units already left the Almacén on dispatch: nothing to move.
      // Found or returned ones enter where they are now.
      if (data.status !== "written_off") {
        await recordMovement(tx, {
          productId: item.productId,
          refId: item.transferUuid,
          actorId: data.actorId,
          occurredAt: new Date(),
          locationId: data.status === "found_store" ? item.toLocationId : item.fromLocationId,
          qtyDelta: missing,
          type: "transfer_in",
        });
      }
      await tx
        .update(stockTransferItems)
        .set({ shortageStatus: data.status, resolvedBy: data.actorId, resolvedAt: new Date() })
        .where(eq(stockTransferItems.id, item.id));
      return { transferId: item.transferId, productName: item.productName, missing };
    });
  }

  async findTransfer(id: number) {
    const [transfer] = await selectTransfers(eq(stockTransfers.id, id), 1);
    return transfer ?? null;
  }

  async listTransfers(limit: number, filter?: { status?: TransferStatus[]; openShortage?: boolean }) {
    const conditions = [];
    if (filter?.status?.length) conditions.push(inArray(stockTransfers.status, filter.status));
    if (filter?.openShortage) {
      conditions.push(
        inArray(
          stockTransfers.id,
          db
            .select({ id: stockTransferItems.transferId })
            .from(stockTransferItems)
            .where(eq(stockTransferItems.shortageStatus, "open")),
        ),
      );
    }
    const where =
      conditions.length === 0 ? undefined : conditions.length === 1 ? conditions[0] : or(...conditions);
    return selectTransfers(where, limit);
  }

  async pageTransfers(offset: number, limit: number) {
    const [transfers, [{ total }]] = await Promise.all([
      selectTransfers(undefined, limit, offset),
      db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(stockTransfers),
    ]);
    return { transfers, total };
  }

  async createTransferRequest(data: NewTransferRequest) {
    return db.transaction(async (tx) => {
      const [destination] = await tx
        .select({ id: locations.id })
        .from(locations)
        .where(
          and(
            eq(locations.id, data.toLocationId),
            eq(locations.isActive, true),
            ne(locations.kind, "warehouse"),
          ),
        );
      if (!destination) throw new ValidationError("Elige un punto de venta activo");
      const [request] = await tx
        .insert(transferRequests)
        .values({
          toLocationId: destination.id,
          note: data.note,
          priority: data.priority,
          requestedBy: data.actorId,
        })
        .returning({ id: transferRequests.id });
      await tx.insert(transferRequestItems).values(
        data.lines.map((line) => ({
          requestId: request.id,
          productId: line.productId,
          units: line.units,
          presentationId: line.presentationId,
          quantity: line.quantity,
        })),
      );
      return { id: request.id };
    });
  }

  async cancelTransferRequest(id: number, actorId: number) {
    const [row] = await db
      .update(transferRequests)
      .set({ status: "cancelled", closedBy: actorId, closedAt: new Date() })
      .where(and(eq(transferRequests.id, id), eq(transferRequests.status, "pending")))
      .returning({ id: transferRequests.id });
    if (!row) throw new ValidationError("El pedido ya no está pendiente");
  }

  async findTransferRequest(id: number) {
    const [request] = await selectTransferRequests(eq(transferRequests.id, id), 1);
    return request ?? null;
  }

  async findRequestsOfTransfer(transferId: number) {
    return selectTransferRequests(eq(transferRequests.transferId, transferId), 30);
  }

  async listTransferRequests(limit: number, status?: TransferRequestStatus[]) {
    return selectTransferRequests(
      status?.length ? inArray(transferRequests.status, status) : undefined,
      limit,
    );
  }

  async inTransitUnits() {
    const rows = await db
      .select({
        productId: stockTransferItems.productId,
        units: sql<number>`sum(${stockTransferItems.units})::int`,
      })
      .from(stockTransferItems)
      .innerJoin(stockTransfers, eq(stockTransfers.id, stockTransferItems.transferId))
      .where(eq(stockTransfers.status, "in_transit"))
      .groupBy(stockTransferItems.productId);
    return new Map(rows.map((row) => [row.productId, Number(row.units)]));
  }

  async listDiscrepancies(limit: number) {
    const rows = await selectDiscrepancies()
      .orderBy(
        // Open first, then the latest.
        sql`${receiptDiscrepancies.status} = 'open' desc`,
        desc(receiptDiscrepancies.createdAt),
      )
      .limit(limit);
    return rows.map(toDiscrepancy);
  }

  async findDiscrepancy(id: number) {
    const [row] = await selectDiscrepancies()
      .where(eq(receiptDiscrepancies.id, id))
      .limit(1);
    return row ? toDiscrepancy(row) : null;
  }

  async resolveDiscrepancy(data: {
    id: number;
    status: DiscrepancyResolution;
    note: string | null;
    expiresAt: string | null;
    actorId: number;
  }) {
    await db.transaction(async (tx) => {
      const [gap] = await tx
        .select()
        .from(receiptDiscrepancies)
        .where(eq(receiptDiscrepancies.id, data.id))
        .for("update");
      // Resolved meanwhile by someone else: nothing to do twice.
      if (!gap || gap.status !== "open") {
        throw new ValidationError("Esta diferencia ya fue resuelta");
      }
      const warehouseId = await requireLocation(tx, "warehouse");
      const now = new Date();
      const [item] = await tx
        .select({ unitCost: goodsReceiptItems.unitCost })
        .from(goodsReceiptItems)
        .where(eq(goodsReceiptItems.id, gap.receiptItemId));

      if (data.status === "replenished") {
        // The missing units finally arrived at the Almacén.
        const units = -gap.units;
        await recordMovement(tx, {
          productId: gap.productId,
          locationId: warehouseId,
          qtyDelta: units,
          type: "purchase_receipt",
          refId: gap.uuid,
          unitCost: item?.unitCost ?? null,
          note: "Repuesto por el proveedor",
          actorId: data.actorId,
          occurredAt: now,
        });
        if (data.expiresAt) {
          await addToLot(tx, gap.productId, warehouseId, data.expiresAt, units);
        }
      } else if (data.status === "returned") {
        // The extra units went back to the supplier.
        await recordMovement(tx, {
          productId: gap.productId,
          locationId: warehouseId,
          qtyDelta: -gap.units,
          type: "supplier_return",
          refId: gap.uuid,
          unitCost: item?.unitCost ?? null,
          note: "Devuelto al proveedor",
          actorId: data.actorId,
          occurredAt: now,
        });
        await consumeLots(tx, gap.productId, warehouseId, gap.units);
      }

      await tx
        .update(receiptDiscrepancies)
        .set({
          status: data.status,
          resolutionNote: data.note,
          resolvedBy: data.actorId,
          resolvedAt: now,
        })
        .where(eq(receiptDiscrepancies.id, data.id));
    });
  }
}

function selectDiscrepancies() {
  return db
    .select({
      gap: receiptDiscrepancies,
      receivedAt: goodsReceipts.receivedAt,
      docNumber: goodsReceipts.docNumber,
      supplierName: sql<string | null>`coalesce(${suppliers.tradeName}, ${suppliers.businessName})`,
      productName: products.name,
      tracksExpiry: sql<boolean>`coalesce(${products.tracksExpiry}, ${categories.tracksExpiry})`,
      invoiceUnits: goodsReceiptItems.units,
      receivedUnits: goodsReceiptItems.receivedUnits,
      resolvedByName: users.name,
    })
    .from(receiptDiscrepancies)
    .innerJoin(goodsReceipts, eq(goodsReceipts.id, receiptDiscrepancies.receiptId))
    .innerJoin(
      goodsReceiptItems,
      eq(goodsReceiptItems.id, receiptDiscrepancies.receiptItemId),
    )
    .innerJoin(products, eq(products.id, receiptDiscrepancies.productId))
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(suppliers, eq(suppliers.id, goodsReceipts.supplierId))
    .leftJoin(users, eq(users.id, receiptDiscrepancies.resolvedBy));
}

function toDiscrepancy(
  row: Awaited<ReturnType<typeof selectDiscrepancies>>[number],
): ReceiptDiscrepancy {
  return {
    id: row.gap.id,
    receiptId: row.gap.receiptId,
    receivedAt: row.receivedAt,
    supplierName: row.supplierName,
    docNumber: row.docNumber,
    productId: row.gap.productId,
    productName: row.productName,
    tracksExpiry: row.tracksExpiry,
    invoiceUnits: row.invoiceUnits,
    receivedUnits: row.receivedUnits,
    units: row.gap.units,
    amount: Number(row.gap.amount),
    status: row.gap.status,
    resolutionNote: row.gap.resolutionNote,
    resolvedByName: row.resolvedByName,
    resolvedAt: row.gap.resolvedAt,
  };
}

// Transfers with their lines, newest first.
async function selectTransfers(
  where: ReturnType<typeof eq> | ReturnType<typeof or> | undefined,
  limit: number,
  offset = 0,
): Promise<StockTransfer[]> {
  const fromLocation = alias(locations, "from_location");
  const toLocation = alias(locations, "to_location");
  const receiver = alias(users, "receiver");
  const rows = await db
    .select({
      transfer: stockTransfers,
      fromName: fromLocation.name,
      toName: toLocation.name,
      createdByName: users.name,
      receivedByName: receiver.name,
    })
    .from(stockTransfers)
    .innerJoin(fromLocation, eq(fromLocation.id, stockTransfers.fromLocationId))
    .innerJoin(toLocation, eq(toLocation.id, stockTransfers.toLocationId))
    .leftJoin(users, eq(users.id, stockTransfers.createdBy))
    .leftJoin(receiver, eq(receiver.id, stockTransfers.receivedBy))
    .where(where)
    // The id breaks ties, so a page never repeats or skips a transfer.
    .orderBy(desc(stockTransfers.createdAt), desc(stockTransfers.id))
    .limit(limit)
    .offset(offset);
  if (rows.length === 0) return [];
  const transferIds = rows.map((row) => row.transfer.id);

  // The requests each one closed (several may share one transfer).
  const closed = await db
    .select({
      id: transferRequests.id,
      transferId: transferRequests.transferId,
      priority: transferRequests.priority,
    })
    .from(transferRequests)
    .where(inArray(transferRequests.transferId, transferIds))
    .orderBy(asc(transferRequests.id));

  const items = await db
    .select({
      itemId: stockTransferItems.id,
      transferId: stockTransferItems.transferId,
      productId: stockTransferItems.productId,
      productName: products.name,
      units: stockTransferItems.units,
      receivedUnits: stockTransferItems.receivedUnits,
      shortageReason: stockTransferItems.shortageReason,
      shortageStatus: stockTransferItems.shortageStatus,
    })
    .from(stockTransferItems)
    .innerJoin(products, eq(products.id, stockTransferItems.productId))
    .where(
      inArray(
        stockTransferItems.transferId,
        rows.map((row) => row.transfer.id),
      ),
    )
    .orderBy(stockTransferItems.id);

  return rows.map(({ transfer, fromName, toName, createdByName, receivedByName }) => {
    const requests = closed.filter((r) => r.transferId === transfer.id);
    return {
    id: transfer.id,
    createdAt: transfer.createdAt,
    toLocationId: transfer.toLocationId,
    fromName,
    toName,
    note: transfer.note,
    createdByName,
    requestIds: requests.map((r) => r.id),
    requestPriority: highestPriority(requests.map((r) => r.priority)),
    status: transfer.status,
    receivedAt: transfer.receivedAt,
    receivedByName,
    receiveNote: transfer.receiveNote,
    lines: items
      .filter((item) => item.transferId === transfer.id)
      .map(({ transferId, ...line }) => {
        void transferId;
        return line;
      }),
    };
  });
}

// Requests with their lines, newest first.
async function selectTransferRequests(
  where: ReturnType<typeof eq> | ReturnType<typeof inArray> | undefined,
  limit: number,
): Promise<TransferRequest[]> {
  const rows = await db
    .select({
      request: transferRequests,
      toName: locations.name,
      requestedByName: users.name,
    })
    .from(transferRequests)
    .innerJoin(locations, eq(locations.id, transferRequests.toLocationId))
    .leftJoin(users, eq(users.id, transferRequests.requestedBy))
    .where(where)
    .orderBy(desc(transferRequests.createdAt))
    .limit(limit);
  if (rows.length === 0) return [];
  const items = await db
    .select({
      requestId: transferRequestItems.requestId,
      productId: transferRequestItems.productId,
      productName: products.name,
      units: transferRequestItems.units,
      presentationId: transferRequestItems.presentationId,
      presentationName: productPresentations.name,
      quantity: transferRequestItems.quantity,
    })
    .from(transferRequestItems)
    .innerJoin(products, eq(products.id, transferRequestItems.productId))
    .leftJoin(productPresentations, eq(productPresentations.id, transferRequestItems.presentationId))
    .where(
      inArray(
        transferRequestItems.requestId,
        rows.map((row) => row.request.id),
      ),
    )
    .orderBy(transferRequestItems.id);
  return rows.map(({ request, toName, requestedByName }) => ({
    id: request.id,
    createdAt: request.createdAt,
    toLocationId: request.toLocationId,
    toName,
    note: request.note,
    status: request.status,
    priority: request.priority,
    requestedById: request.requestedBy,
    requestedByName,
    transferId: request.transferId,
    lines: items
      .filter((item) => item.requestId === request.id)
      .map(({ productId, productName, units, presentationId, presentationName, quantity }) => ({
        productId,
        productName,
        units,
        presentationId,
        presentationName,
        quantity,
      })),
  }));
}
