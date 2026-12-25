import type { DiscrepancyResolution } from "../services/receiving";
import type {
  GoodsReceipt,
  NewGoodsReceipt,
  NewReception,
  ReceiptForInvoice,
  ReceiptInvoice,
  ReceiptInvoiceStatus,
  ReceiptPaymentStatus,
  SupplierPaymentMethod,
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
} from "../entities/receiving";

// Marking a receipt's invoice paid (with how), or back to unpaid.
export type ReceiptPaymentUpdate =
  | {
      id: number;
      paid: true;
      method: SupplierPaymentMethod;
      note: string | null;
      actorId: number;
      at: Date;
    }
  | { id: number; paid: false };

export interface ReceivingRepository {
  // Into the Almacén, in one transaction: the receipt, its Kardex movements,
  // the dated lots and the products' new average cost.
  createReceipt(data: NewGoodsReceipt): Promise<{ id: number }>;
  // Step 1 by the Almacén: what arrived goes into stock (and its lots) now,
  // without cost; the receipt waits for its invoice.
  // With a uuid already entered, changes nothing and answers that receipt
  // with `duplicate`.
  createReception(data: NewReception): Promise<{ id: number; duplicate: boolean }>;
  findReceiptIdByUuid(uuid: string): Promise<number | null>;
  findReceiptForInvoice(id: number): Promise<ReceiptForInvoice | null>;
  // The invoice photo, added or replaced while the invoice is pending.
  // False when the receipt doesn't exist or its invoice is registered.
  setInvoicePhoto(id: number, url: string): Promise<boolean>;
  // Step 2 by the admin, in one transaction: the invoiced lines and their
  // cost (also on the receipt's Kardex movements), the products' new
  // average cost, the gaps against what arrived, the total and due date.
  // ValidationError if the invoice was registered meanwhile.
  applyInvoice(data: ReceiptInvoice): Promise<{ gaps: number }>;
  countPendingInvoices(): Promise<number>;
  // Products ever received from each supplier (to list them first when its
  // truck arrives).
  productIdsBySupplier(): Promise<Record<number, number[]>>;
  documentExists(
    supplierId: number | null,
    docType: ReceiptDocType,
    docNumber: string,
  ): Promise<boolean>;
  listReceipts(limit: number): Promise<GoodsReceipt[]>;
  findReceiptPayment(id: number): Promise<{
    id: number;
    total: number | null;
    docNumber: string | null;
    invoiceStatus: ReceiptInvoiceStatus;
    paymentStatus: ReceiptPaymentStatus;
    paidMethod: SupplierPaymentMethod | null;
  } | null>;
  setReceiptPayment(data: ReceiptPaymentUpdate): Promise<void>;
  // Almacén → Tienda. Locks the Almacén balances and refuses to move more
  // than there is (ValidationError).
  // To the kiosk the units leave now and travel ("in_transit") until the
  // cashier receives them; to a vending machine they arrive at once.
  createTransfer(data: NewStockTransfer): Promise<{ id: number; inTransit: boolean }>;
  // The cashier's count: what arrived enters the destination (with its
  // lots); what's missing stays open for the admin. Locks the transfer and
  // refuses one already received (ValidationError).
  receiveTransfer(data: TransferReceipt): Promise<void>;
  findTransfer(id: number): Promise<StockTransfer | null>;
  // The admin's decision on units that didn't arrive (only an open one):
  // found or returned units enter that place; lost ones change nothing.
  resolveTransferShortage(data: {
    itemId: number;
    status: TransferShortageResolution;
    actorId: number;
  }): Promise<{ transferId: number; productName: string; missing: number }>;
  // Newest first; the filters are alternatives (any of them matches).
  listTransfers(
    limit: number,
    filter?: { status?: TransferStatus[]; openShortage?: boolean },
  ): Promise<StockTransfer[]>;
  // One page of every transfer, newest first, and how many there are.
  pageTransfers(offset: number, limit: number): Promise<{ transfers: StockTransfer[]; total: number }>;
  // Units on their way, per product.
  inTransitUnits(): Promise<Map<number, number>>;
  // The admin's requests to the Almacén.
  createTransferRequest(data: NewTransferRequest): Promise<{ id: number }>;
  // Only a pending one (ValidationError otherwise).
  cancelTransferRequest(id: number, actorId: number): Promise<void>;
  findTransferRequest(id: number): Promise<TransferRequest | null>;
  findRequestsOfTransfer(transferId: number): Promise<TransferRequest[]>;
  listTransferRequests(limit: number, status?: TransferRequestStatus[]): Promise<TransferRequest[]>;
  // Open ones first, then the latest resolved.
  listDiscrepancies(limit: number): Promise<ReceiptDiscrepancy[]>;
  findDiscrepancy(id: number): Promise<ReceiptDiscrepancy | null>;
  // Closes it; "replenished" puts the units into the Almacén and "returned"
  // takes the extra units out, in the same transaction.
  resolveDiscrepancy(data: {
    id: number;
    status: DiscrepancyResolution;
    note: string | null;
    expiresAt: string | null;
    actorId: number;
  }): Promise<void>;
}
