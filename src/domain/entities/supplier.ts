// A company (or person) the minimarket buys from. A supplier delivers one or
// more categories and a category can be delivered by several suppliers
// (Bebidas: Backus, AJE, Lindley…), hence a many-to-many relation.
export interface SupplierCategoryRef {
  id: number;
  name: string;
}

// When the store orders, how the supplier delivers and how it gets paid
// (shared by Supplier and SupplierData).
interface DeliveryAndPayment {
  // Weekdays the store places its order (0 = Sunday … 6), sorted.
  orderDays: number[];
  // Usual window to place the order, "HH:MM".
  orderTimeFrom: string | null;
  orderTimeTo: string | null;
  // Weekdays the order arrives (0 = Sunday … 6 = Saturday), sorted.
  deliveryDays: number[];
  // Usual delivery window, "HH:MM".
  deliveryTimeFrom: string | null;
  deliveryTimeTo: string | null;
  driverName: string | null;
  driverPhone: string | null;
  // Banks it takes transfers in, free text ("BCP, BBVA").
  banks: string | null;
  acceptsYapePlin: boolean;
  // Number to pay by Yape/Plin; null unless acceptsYapePlin.
  yapePlinPhone: string | null;
  givesCredit: boolean;
  // Days of credit; null unless givesCredit.
  creditDays: number | null;
}

export interface Supplier extends DeliveryAndPayment {
  id: number;
  // 11-digit SUNAT RUC; null for small suppliers without one.
  ruc: string | null;
  // Razón social, as on the invoice.
  businessName: string;
  // Nombre comercial / brand the staff knows them by.
  tradeName: string | null;
  // Salesperson who takes the orders, and their phone.
  contactName: string | null;
  phone: string | null;
  // Correo corporativo.
  email: string | null;
  // Dirección fiscal.
  address: string | null;
  website: string | null;
  // Who to call with complaints (expired, missing or damaged goods).
  claimsContactName: string | null;
  claimsPhone: string | null;
  // Link to the up-to-date catalog / price list.
  catalogUrl: string | null;
  notes: string | null;
  isActive: boolean;
  categories: SupplierCategoryRef[];
  // When the record was created / last edited (for the Excel reports).
  createdAt?: Date;
  updatedAt?: Date;
}

export interface SupplierData extends DeliveryAndPayment {
  ruc: string | null;
  businessName: string;
  tradeName: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
  claimsContactName: string | null;
  claimsPhone: string | null;
  catalogUrl: string | null;
  notes: string | null;
  categoryIds: number[];
}

// Monday first, as the week is read in Peru.
export const WEEKDAYS: { value: number; short: string; letter: string }[] = [
  { value: 1, short: "Lun", letter: "L" },
  { value: 2, short: "Mar", letter: "M" },
  { value: 3, short: "Mié", letter: "M" },
  { value: 4, short: "Jue", letter: "J" },
  { value: 5, short: "Vie", letter: "V" },
  { value: 6, short: "Sáb", letter: "S" },
  { value: 0, short: "Dom", letter: "D" },
];

// "Lun, Jue · 09:00–11:00"; null when nothing is set. For the order days
// and for the delivery days alike.
export function formatDeliverySchedule(
  days: number[],
  from: string | null,
  to: string | null,
): string | null {
  const dayText = WEEKDAYS.filter((d) => days.includes(d.value))
    .map((d) => d.short)
    .join(", ");
  const timeText =
    from && to ? `${from}–${to}` : from ? `desde ${from}` : to ? `hasta ${to}` : "";
  const parts = [dayText, timeText].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

// "BCP, BBVA · Yape/Plin · Crédito 15 días"; null when it takes none of them.
export function formatPaymentMethods(
  supplier: Pick<Supplier, "banks" | "acceptsYapePlin" | "givesCredit" | "creditDays">,
): string | null {
  const parts = [
    supplier.banks,
    supplier.acceptsYapePlin && "Yape/Plin",
    supplier.givesCredit &&
      (supplier.creditDays ? `Crédito ${supplier.creditDays} días` : "Crédito"),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}
