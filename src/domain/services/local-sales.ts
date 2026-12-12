// The till's catalog is a snapshot taken when the page loaded. Sales charged
// since then must still lower the shelf count shown to the cashier, until a
// newer snapshot already includes them.

export interface LocalSale {
  id: string;
  items: { productId: number; quantity: number }[];
  // When the server accepted it (ms); null while it is queued (offline).
  syncedAt: number | null;
}

// A sale is in the snapshot only if it reached the server before the
// snapshot was taken; any other is subtracted here.
export function isInCatalog(sale: LocalSale, catalogAtMs: number) {
  return sale.syncedAt !== null && sale.syncedAt <= catalogAtMs;
}

export function unitsSoldOutsideCatalog(sales: LocalSale[], catalogAtMs: number): Map<number, number> {
  const sold = new Map<number, number>();
  for (const sale of sales) {
    if (isInCatalog(sale, catalogAtMs)) continue;
    for (const item of sale.items) sold.set(item.productId, (sold.get(item.productId) ?? 0) + item.quantity);
  }
  return sold;
}
