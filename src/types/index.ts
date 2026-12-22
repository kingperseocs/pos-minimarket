import type { CaptureSource } from "@/domain/value-objects/capture-source";

export type CartItem = {
  productId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  // One unit is the worker's birthday gift.
  isGift: boolean;
  // Scanned with the reader, or picked on screen (any tap makes it manual).
  captureSource: CaptureSource;
  // Worker-discount option the cashier picked for this product instead of
  // the sale's (20% here, 30% on the rest). Absent: the sale's.
  promoId?: number | null;
  // Units of this line the cashier chose for the worker's discount (tapping
  // the squares). Absent on every line: the first units of the basket.
  discountUnits?: number;
};
