import type { CaptureSource } from "../value-objects/capture-source";
import type { DiscrepancyResolution } from "../services/receiving";

export type ReceiptDocType = "factura" | "boleta" | "guia" | "ninguno";

export const RECEIPT_DOC_TYPES: ReceiptDocType[] = [
  "factura",
  "boleta",
  "guia",
  "ninguno",
];

export const RECEIPT_DOC_TYPE_LABELS: Record<ReceiptDocType, string> = {
  factura: "Factura",
  boleta: "Boleta",
  guia: "Guía de remisión",
  ninguno: "Sin documento",
};

// The supplier's invoice of a receipt: reviewed on arrival, paid later.
export type ReceiptPaymentStatus = "pending" | "paid";
export type SupplierPaymentMethod = "cash" | "yape" | "transfer";

export const SUPPLIER_PAYMENT_METHODS: SupplierPaymentMethod[] = [
  "cash",
  "yape",
  "transfer",
];

export const SUPPLIER_PAYMENT_METHOD_LABELS: Record<SupplierPaymentMethod, string> = {
  cash: "Efectivo",
  yape: "Yape/Plin",
  transfer: "Transferencia",
};

// Step 2 of a receipt entered by the Almacén: its invoice, typed by the admin.
export type ReceiptInvoiceStatus = "pending" | "registered";

// A receipt line already converted to units and cost per unit.
export interface PreparedReceiptLine {
  productId: number;
  presentationId: number | null;
  quantity: number;
  // What the invoice says / what actually arrived (both in units).
  units: number;
  receivedUnits: number;
  // Paid for the line, after the supplier's discount.
  lineTotal: number;
  // Invoice amount before the discount, and the discount (null / 0: none).
  listTotal: number | null;
  discountPercent: number;
  unitCost: number;
  isBonus: boolean;
  expiresAt: string | null;
  captureSource: CaptureSource | null;
}

export interface NewGoodsReceipt {
  supplierId: number | null;
  docType: ReceiptDocType;
  docNumber: string | null;
  note: string | null;
  total: number;
  // When the invoice has to be paid (arrival day + supplier's credit days).
  dueDate: string;
  lines: PreparedReceiptLine[];
  actorId: number;
}

// What the Almacén counted on arrival, without prices: the invoice comes
// later (registerInvoice).
export interface ReceptionLine {
  productId: number;
  presentationId: number | null;
  // Presentations counted (2 Cajas) and the units they hold (2 × 36).
  quantity: number;
  receivedUnits: number;
  expiresAt: string | null;
  captureSource: CaptureSource | null;
}

export interface NewReception {
  supplierId: number | null;
  note: string | null;
  invoicePhotoUrl: string | null;
  lines: ReceptionLine[];
  actorId: number;
  // When it was counted: before now if the phone had no connection.
  receivedAt: Date;
  // Chosen by the phone app, so sending it again can't enter it twice.
  uuid?: string;
}

// A received line as the admin sees it when typing the invoice.
export interface ReceivedLineForInvoice {
  itemId: number;
  productId: number;
  productName: string;
  presentationId: number | null;
  presentationName: string | null;
  supplierCode: string | null;
  unitsPerPresentation: number;
  quantity: number;
  receivedUnits: number;
  expiresAt: string | null;
  priceSale: number;
}

export interface ReceiptForInvoice {
  id: number;
  supplierId: number | null;
  supplierName: string | null;
  receivedAt: Date;
  createdByName: string | null;
  note: string | null;
  invoiceStatus: ReceiptInvoiceStatus;
  invoicePhotoUrl: string | null;
  lines: ReceivedLineForInvoice[];
}

// An invoiced line: an existing received line (itemId) or one the supplier
// invoiced that never arrived (itemId null, nothing received).
export interface InvoicedLine {
  itemId: number | null;
  productId: number;
  presentationId: number | null;
  quantity: number;
  units: number;
  receivedUnits: number;
  lineTotal: number;
  listTotal: number | null;
  discountPercent: number;
  unitCost: number;
  isBonus: boolean;
}

export interface ReceiptInvoice {
  receiptId: number;
  docType: ReceiptDocType;
  docNumber: string | null;
  total: number;
  dueDate: string;
  lines: InvoicedLine[];
  actorId: number;
  at: Date;
}

export interface GoodsReceiptLine {
  productName: string;
  presentationName: string | null;
  quantity: number;
  units: number;
  receivedUnits: number;
  // null while the invoice isn't registered.
  lineTotal: number | null;
  listTotal: number | null;
  discountPercent: number;
  isBonus: boolean;
  expiresAt: string | null;
}

export interface GoodsReceipt {
  id: number;
  receivedAt: Date;
  supplierName: string | null;
  docType: ReceiptDocType;
  docNumber: string | null;
  // null while the invoice isn't registered.
  total: number | null;
  note: string | null;
  createdByName: string | null;
  invoiceStatus: ReceiptInvoiceStatus;
  invoicePhotoUrl: string | null;
  paymentStatus: ReceiptPaymentStatus;
  dueDate: string | null;
  paidAt: Date | null;
  paidMethod: SupplierPaymentMethod | null;
  paidByName: string | null;
  paymentNote: string | null;
  lines: GoodsReceiptLine[];
}

export interface NewStockTransfer {
  // Units per product (already converted from presentations).
  lines: { productId: number; units: number; captureSource: CaptureSource | null }[];
  // Active point of sale (the kiosk or a vending machine).
  toLocationId: number;
  note: string | null;
  actorId: number;
  // The requests it fulfils, if any (closed in the same transaction).
  requestIds?: number[];
}

// What the admin asks the Almacén to send; the warehouse keeper dispatches
// it as one transfer (sending less when there isn't enough).
export type TransferRequestStatus = "pending" | "dispatched" | "cancelled";

export const TRANSFER_REQUEST_STATUS_LABELS: Record<TransferRequestStatus, string> = {
  pending: "Por preparar",
  dispatched: "Despachado",
  cancelled: "Cancelado",
};

// How soon the point of sale needs it: the Almacén prepares high ones first.
export type TransferRequestPriority = "high" | "medium" | "low";

export const TRANSFER_REQUEST_PRIORITIES: TransferRequestPriority[] = ["high", "medium", "low"];

export const TRANSFER_REQUEST_PRIORITY_LABELS: Record<TransferRequestPriority, string> = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
};

export const TRANSFER_REQUEST_PRIORITY_ICONS: Record<TransferRequestPriority, string> = {
  high: "🔴",
  medium: "🟡",
  low: "🟢",
};

export interface TransferRequestLine {
  productId: number;
  productName: string;
  // The total in units (what the Almacén must have).
  units: number;
  // How it was asked for ("2 Cajas"); all null = in units.
  presentationId: number | null;
  presentationName: string | null;
  quantity: number | null;
}

export interface TransferRequest {
  id: number;
  createdAt: Date;
  toLocationId: number;
  toName: string;
  note: string | null;
  status: TransferRequestStatus;
  priority: TransferRequestPriority;
  requestedById: number | null;
  requestedByName: string | null;
  transferId: number | null;
  lines: TransferRequestLine[];
}

export interface NewTransferRequest {
  toLocationId: number;
  note: string | null;
  priority: TransferRequestPriority;
  lines: { productId: number; units: number; presentationId: number | null; quantity: number | null }[];
  actorId: number;
}

// To the kiosk a transfer travels until the cashier checks it; a vending
// machine has no cashier, so its transfers are received on dispatch.
export type TransferStatus = "in_transit" | "received" | "received_with_shortage";
export type TransferShortageReason = "lost" | "damaged" | "other";
export type TransferShortageStatus = "open" | "written_off" | "found_store" | "returned_warehouse";

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  in_transit: "En camino",
  received: "Recibido conforme",
  received_with_shortage: "Recibido con faltantes",
};

export const TRANSFER_SHORTAGE_REASON_LABELS: Record<TransferShortageReason, string> = {
  lost: "Se perdió en el camino",
  damaged: "Llegó dañado",
  other: "Otro motivo",
};

// What the admin decides about units that didn't arrive:
// - written_off: lost or broken; they already left the Almacén, so the
//   stock doesn't change (the dispatch counted them out).
// - found_store: they turned up at the destination after all → enter it.
// - returned_warehouse: they went back to the Almacén → enter it.
export type TransferShortageResolution = Exclude<TransferShortageStatus, "open">;

export const TRANSFER_SHORTAGE_STATUS_LABELS: Record<TransferShortageStatus, string> = {
  open: "Por revisar",
  written_off: "Merma",
  found_store: "Apareció en la tienda",
  returned_warehouse: "Regresó al almacén",
};

export interface StockTransferLine {
  itemId: number;
  productId: number;
  productName: string;
  // Dispatched.
  units: number;
  // Counted by the cashier; null while in transit.
  receivedUnits: number | null;
  shortageReason: TransferShortageReason | null;
  shortageStatus: TransferShortageStatus | null;
}

export interface StockTransfer {
  id: number;
  createdAt: Date;
  toLocationId: number;
  fromName: string;
  toName: string;
  note: string | null;
  createdByName: string | null;
  // The requests it fulfilled; empty when the Almacén sent it on its own.
  requestIds: number[];
  // Their highest priority (null without a request).
  requestPriority: TransferRequestPriority | null;
  status: TransferStatus;
  receivedAt: Date | null;
  receivedByName: string | null;
  receiveNote: string | null;
  lines: StockTransferLine[];
}

// What the cashier counted, per line.
export interface TransferReceipt {
  transferId: number;
  lines: { itemId: number; receivedUnits: number; reason: TransferShortageReason | null }[];
  note: string | null;
  actorId: number;
}

export type DiscrepancyStatus = "open" | DiscrepancyResolution;

export const DISCREPANCY_STATUS_LABELS: Record<DiscrepancyStatus, string> = {
  open: "Por resolver",
  replenished: "El proveedor lo trajo",
  credited: "El proveedor lo descontó",
  written_off: "Se asumió la pérdida",
  kept: "Nos quedamos con lo extra",
  returned: "Se devolvió al proveedor",
};

// A receipt line where what arrived didn't match the invoice.
export interface ReceiptDiscrepancy {
  id: number;
  receiptId: number;
  receivedAt: Date;
  supplierName: string | null;
  docNumber: string | null;
  productId: number;
  productName: string;
  tracksExpiry: boolean;
  invoiceUnits: number;
  receivedUnits: number;
  // < 0 missing, > 0 extra.
  units: number;
  amount: number;
  status: DiscrepancyStatus;
  resolutionNote: string | null;
  resolvedByName: string | null;
  resolvedAt: Date | null;
}
