"use client";

import { AlertTriangleIcon, SearchIcon, ShoppingBasketIcon } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { PAYMENT_TYPE_LABELS, type PaymentType } from "@/domain/entities/sale";
import { birthdayGiftAvailable } from "@/domain/services/birthday";
import {
  buildWorkerDiscountRule,
  unitsPerDayOf,
  maxRedeemableSoles,
  pointsForSoles,
  priceSale,
  saleLines,
} from "@/domain/services/sale-pricing";
import {
  CatalogAge,
  ScanFlash,
  useScanFlash,
} from "@/components/scanner/scanner-status";
import { buildBarcodeIndex } from "@/domain/services/barcode-scan";
import type { CaptureSource } from "@/domain/value-objects/capture-source";
import { useCart } from "@/hooks/use-cart";
import { useIsMobile } from "@/hooks/use-mobile";
import { useCatalogRefresh } from "@/hooks/use-catalog-refresh";
import { useLocalSales } from "@/hooks/use-local-sales";
import { useScanner } from "@/hooks/use-scanner";
import { useCameraSupport } from "@/hooks/use-camera-scanner";
import { CameraButton, CameraScanner } from "@/components/scanner/camera-scanner";
import { useCashShift } from "@/hooks/use-cash-shift";
import { enqueueSale } from "@/infrastructure/offline/queue";
import { runSync } from "@/infrastructure/offline/sync-engine";
import type { CachedPolicy, PendingSale } from "@/infrastructure/offline/types";
import { refreshWorkerSnapshot } from "@/infrastructure/offline/worker-cache";
import { storeDateKey } from "@/domain/value-objects/store-time";
import { formatSoles } from "@/lib/money";
import { CategoryChips } from "./category-chips";
import { CartPanel, type PromoOption } from "./cart-panel";
import { type SidebarCategory, CategorySidebar } from "./category-sidebar";
import { CheckoutDialog } from "./checkout-dialog";
import { type ChargedSale, SaleDocumentDialog } from "./sale-document-dialog";
import type { SaleDocumentRequest } from "@/domain/entities/sale-document";
import { type ShelfExpiry, ExpiryReminder } from "./expiry-reminder";
import { OfflineIndicator } from "./offline-indicator";
import { OpenShiftPanel } from "./open-shift-panel";
import { PosHelp } from "./pos-help";
import { ProductGrid } from "./product-grid";
import { isAlert, stockState } from "@/domain/services/stock-alert";
import { RedeemPointsDialog } from "./redeem-points-dialog";
import { SearchBar } from "./search-bar";
import { ShiftMenu } from "./shift-menu";
import { type AppliedWorker, WorkerDiscountDialog } from "./worker-discount-dialog";
import { StockLegend } from "@/components/stock-legend";

type Product = {
  id: number;
  name: string;
  barcode: string | null;
  categoryId: number;
  categoryName: string;
  categoryIcon: string | null;
  priceSale: number;
  imageUrl?: string | null;
  // Units on the counter (mostrador) when the catalog was loaded, its
  // levels, and what waits in the backroom.
  storeUnits?: number;
  backroomUnits?: number;
  minStock?: number;
  criticalStock?: number;
};

type BoxCode = { id: number; productId: number; barcode: string | null; name: string };

export function PosScreen({
  products,
  categories,
  cashierId,
  shelfExpiry,
  boxCodes,
  catalogAt,
  promoDiscounts,
}: {
  products: Product[];
  // Every active category, in the admin's order. Shown even when none of
  // its products is on the shop floor yet.
  categories: SidebarCategory[];
  // Percentage discounts the admin offers (active ones).
  promoDiscounts: PromoOption[];
  cashierId: number;
  boxCodes: BoxCode[];
  // When the server built this catalog (old = page served from the cache).
  catalogAt: string;
  // Shop-floor lots to check (expired or inside their warning window).
  shelfExpiry: ShelfExpiry[];
}) {
  const cart = useCart();
  // Selling needs an open till shift ("Abrir caja") on this device.
  const cash = useCashShift(cashierId);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  // The sale just charged: its boleta / factura / proforma shows up to print.
  const [chargedSale, setChargedSale] = useState<ChargedSale | null>(null);
  // Electronic document of the sale being charged (boleta by default), and
  // the sale whose document the till is waiting for after confirming.
  const [saleDocument, setSaleDocument] = useState<SaleDocumentRequest>({ type: "boleta" });
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [paymentType, setPaymentType] = useState<PaymentType>("cash");
  const [workerDialogOpen, setWorkerDialogOpen] = useState(false);
  const [worker, setWorker] = useState<{
    applied: AppliedWorker;
    policy: CachedPolicy;
  } | null>(null);
  // Percentage the cashier chose for the identified worker (from Descuentos).
  const [promo, setPromo] = useState<PromoOption | null>(null);
  // The worker confirmed (birth date) spending their points on this sale.
  const [redeem, setRedeem] = useState(false);
  const [redeemDialogOpen, setRedeemDialogOpen] = useState(false);
  // The sale's uuid is the sync's idempotency key (the numeric id — the
  // order number — comes later, from the server).
  const saleUuidRef = useRef<string | null>(null);
  function currentSaleUuid() {
    saleUuidRef.current ??= crypto.randomUUID();
    return saleUuidRef.current;
  }

  // Download the worker list + discount rule so the discount also works
  // without internet.
  useEffect(() => {
    void refreshWorkerSnapshot({ force: true });
  }, []);

  // Picks up products, categories and discounts the admin changed while
  // this tab was open.
  useCatalogRefresh(catalogAt);
  // Sales charged since the catalog loaded, so the shelf count drops at once.
  const router = useRouter();
  const localSales = useLocalSales(catalogAt);

  // Checked when charging too: a till left open past midnight must not
  // keep offering yesterday's birthday gift.
  const giftAvailable =
    worker !== null &&
    birthdayGiftAvailable({
      birthDate: worker.applied.birthDate,
      giftUsedThisYear: worker.applied.usage.giftUsedThisYear,
      giftMaxAmount: worker.policy.birthdayGiftMaxAmount,
      at: new Date(),
    });
  const discount = worker
    ? buildWorkerDiscountRule(
        { ...worker.policy, maxDiscountedUnitsPerDay: unitsPerDayOf(worker.policy) },
        { discountedUnitsToday: worker.applied.usage.discountedUnitsToday ?? 0 },
        giftAvailable,
      )
    : null;
  const rule = discount?.rule ?? null;
  const promoRule = promo && { id: promo.id, percent: promo.percent };
  // Each line with the percentage picked for it, if any (from the admin's
  // list; an option removed since falls back to the sale's).
  const pricedLines = cart.items.map((item) => {
    const own = item.promoId ? promoDiscounts.find((d) => d.id === item.promoId) : undefined;
    return { ...item, promo: own ? { id: own.id, percent: own.percent } : null };
    // discountUnits (the squares the cashier tapped) travels as is.
  });
  const basePricing = priceSale(pricedLines, rule, promoRule);
  // As many whole soles as the points cover; follows the basket as it
  // changes.
  const redeemableSoles = worker
    ? maxRedeemableSoles(worker.applied.pointsBalance, rule, basePricing.total)
    : 0;
  const pricing =
    redeem && redeemableSoles > 0
      ? priceSale(pricedLines, rule, promoRule, redeemableSoles)
      : basePricing;
  const workerPoints = worker
    ? {
        balance: worker.applied.pointsBalance,
        rules: {
          pointsPerSol: worker.policy.pointsPerSol,
          redeemPointsPerSol: worker.policy.redeemPointsPerSol ?? 0,
          minRedeemPoints: worker.policy.minRedeemPoints ?? 0,
        },
        redeemableSoles,
        redeemablePoints: pointsForSoles(redeemableSoles, rule),
      }
    : null;

  let workerNotice: string | null = null;
  if (worker && discount) {
    if (discount.limitReached === "daily") {
      workerNotice = "Ya usó su descuento de hoy · esta compra suma puntos";
    }
    // Below the minimum, the tickets bar in the basket says how many are
    // missing.
  }

  // The worker's discount tickets: how many there are and how many are on
  // a product. Null until a worker and a percentage are chosen.
  const ticketsTotal = rule?.unitsPerSale ?? 0;
  const ticketsUsed = pricing.lines.reduce((sum, l) => sum + l.discountedQuantity, 0);
  const discountActive = pricing.promo !== null && ticketsUsed > 0;

  // Tapping a square: puts the discount on that product's unit or takes it
  // off. The current split (automatic or chosen) becomes the cashier's
  // choice, so the other squares stay where they are.
  function toggleDiscountUnit(productId: number, add: boolean) {
    if (add && ticketsUsed >= ticketsTotal) {
      toast.info(`Ya usaste los ${ticketsTotal} descuentos`, {
        id: "tickets-full",
        description: "Toca un cuadrito verde de otro producto para quitarlo y vuelve a intentar.",
      });
      return;
    }
    const choices = new Map(
      cart.items.map((item, index) => [item.productId, pricing.lines[index]?.discountedQuantity ?? 0]),
    );
    choices.set(productId, Math.max(0, (choices.get(productId) ?? 0) + (add ? 1 : -1)));
    cart.setDiscountUnits(choices);
  }

  // "Descuento activado" once, when the purchase reaches the minimum.
  const announcedRef = useRef(false);
  useEffect(() => {
    if (!discountActive) {
      announcedRef.current = false;
      return;
    }
    if (announcedRef.current || !pricing.promo) return;
    announcedRef.current = true;
    toast.success(`🎉 Descuento activado: ${pricing.promo.percent}%`, {
      id: "discount-on",
      description: `Va en ${ticketsUsed} ${ticketsUsed === 1 ? "producto" : "productos"} (los cuadritos verdes). Puedes moverlos tocándolos.`,
    });
  }, [discountActive, pricing.promo, ticketsUsed]);

  function toggleGift(productId: number) {
    const item = cart.items.find((i) => i.productId === productId);
    cart.setGift(item?.isGift ? null : productId);
  }

  function applyWorker(applied: AppliedWorker, policy: CachedPolicy) {
    setWorker({ applied, policy });
    // With a single discount registered there is nothing to choose: it is
    // applied right away (it still needs the minimum of products).
    const only = promoDiscounts.length === 1 ? promoDiscounts[0] : null;
    setPromo(only);
    setRedeem(false);
    cart.setDiscountUnits(null);
    toast.success(`${applied.fullName} identificado`, {
      description: only
        ? `Descuento ${only.percent}% listo: va en ${unitsPerDayOf(policy)} productos cuando lleve más de ${unitsPerDayOf(policy)}.`
        : "Elige el % en la cesta.",
    });
  }

  function selectPromo(next: PromoOption | null) {
    // Only an identified worker gets a discount; the UI shows the list only
    // then, this is the guard.
    if (next && !worker) return;
    setPromo(next);
    if (!next) cart.setDiscountUnits(null);
    if (next) {
      toast.success(`${next.percent}% para ${worker!.applied.fullName}`, {
        description: `Va en ${unitsPerDayOf(worker!.policy)} productos cuando lleve más de ${unitsPerDayOf(worker!.policy)}.`,
      });
    }
  }

  function removeWorker() {
    setWorker(null);
    setPromo(null);
    cart.setDiscountUnits(null);
    setRedeem(false);
    cart.setGift(null);
  }

  function startCheckout() {
    setCheckoutOpen(true);
    return true;
  }

  // The sidebar lists main categories; a subcategory (Galletas saladas)
  // sells inside its main one (Galletas) and filters it with a chip. A
  // subcategory whose main category is inactive shows as main.
  const mainOf = useMemo(() => {
    const parents = new Map(categories.map((c) => [c.value, c.parentId]));
    return (id: number) => {
      const parentId = parents.get(id) ?? null;
      return parentId !== null && parents.has(parentId) ? parentId : id;
    };
  }, [categories]);
  const mainCategories = useMemo(
    () => categories.filter((c) => mainOf(c.value) === c.value),
    [categories, mainOf],
  );

  // Categories with something sellable on the shop floor (a main category
  // counts its subcategories); the others are still listed (dimmed) so a
  // new category is visible right away.
  const stockedCategoryIds = useMemo(
    () =>
      new Set(
        products
          .filter((p) => (p.storeUnits ?? 0) > 0)
          .flatMap((p) => [p.categoryId, mainOf(p.categoryId)]),
      ),
    [products, mainOf],
  );

  const productsPerCategory = useMemo(() => {
    const counts = new Map<number, number>();
    for (const p of products) counts.set(mainOf(p.categoryId), (counts.get(mainOf(p.categoryId)) ?? 0) + 1);
    return counts;
  }, [products, mainOf]);

  // Start on the first category that has something to sell; on a phone, on
  // "Todas" (null), which only its chips offer.
  const isMobile = useIsMobile();
  const [chosenCategory, setSelectedCategory] = useState<number | null>(null);
  // Fixed at the start: selling out a category doesn't move the cashier.
  const [startCategory] = useState(
    () => mainCategories.find((c) => stockedCategoryIds.has(c.value))?.value ?? null,
  );
  const firstCategory = mainCategories.some((c) => c.value === startCategory)
    ? startCategory
    : (mainCategories[0]?.value ?? null);
  // If the chosen category disappears after a catalog refresh (deactivated
  // in the admin panel), fall back to the start instead of a blank grid.
  const selectedCategory = mainCategories.some((c) => c.value === chosenCategory)
    ? chosenCategory
    : isMobile
      ? null
      : firstCategory;
  const subcategories = categories.filter(
    (c) =>
      selectedCategory !== null &&
      c.value !== selectedCategory &&
      mainOf(c.value) === selectedCategory,
  );
  // null = everything in the main category.
  const [chosenSub, setChosenSub] = useState<number | null>(null);
  const selectedSub = subcategories.some((c) => c.value === chosenSub) ? chosenSub : null;

  // What is left on the shelf: the catalog's count minus the sales charged
  // here since it loaded and what is already in the cart, so the badge drops
  // as the cashier adds units and stays down after charging.
  // On the shelf before this basket: the most units a line can take.
  const shelfOf = useMemo(
    () =>
      new Map(
        products.map((p) => [p.id, Math.max(0, (p.storeUnits ?? 0) - (localSales.soldOutsideCatalog.get(p.id) ?? 0))]),
      ),
    [products, localSales.soldOutsideCatalog],
  );
  const stockOf = useMemo(() => {
    const inCart = new Map<number, number>();
    for (const item of cart.items) inCart.set(item.productId, (inCart.get(item.productId) ?? 0) + item.quantity);
    return new Map(
      products.map((p) => {
        const units = (shelfOf.get(p.id) ?? 0) - (inCart.get(p.id) ?? 0);
        return [p.id, { units, state: p.storeUnits === undefined ? ("ok" as const) : stockState(units, p.minStock ?? 0, p.criticalStock) }];
      }),
    );
  }, [products, cart.items, shelfOf]);
  const runningLow = products.filter((p) => isAlert(stockOf.get(p.id)?.state ?? "ok"));
  const [lowOnly, setLowOnly] = useState(false);
  const showLowOnly = lowOnly && runningLow.length > 0;

  const query = search.trim().toLowerCase();
  const visibleProducts = showLowOnly
    ? runningLow.filter((p) => query.length === 0 || p.name.toLowerCase().includes(query))
    : query.length > 0
      ? products.filter((p) => p.name.toLowerCase().includes(query))
      : products.filter((p) =>
          selectedSub !== null
            ? p.categoryId === selectedSub
            : selectedCategory === null || mainOf(p.categoryId) === selectedCategory,
        );
  // "Todas" mixes everything: what can be sold first, sold out at the end.
  if (selectedCategory === null && !showLowOnly) {
    const sellable = (p: Product) => (shelfOf.get(p.id) ?? 0) > 0;
    visibleProducts.sort((a, b) => Number(sellable(b)) - Number(sellable(a)));
  }
  const quantityInCart = new Map(cart.items.map((item) => [item.productId, item.quantity]));
  const unitsInCart = cart.items.reduce((sum, item) => sum + item.quantity, 0);

  async function handleConfirm() {
    const lines = saleLines(cart.items, pricing);
    const sale: PendingSale = {
      id: currentSaleUuid(),
      cashierId,
      shiftUuid: cash.shift?.uuid,
      paymentType,
      items: lines.map((line) => {
        const item = cart.items[line.index];
        return {
          productId: item.productId,
          productName: item.name,
          unitPrice: item.unitPrice,
          quantity: line.quantity,
          lineTotal: line.lineTotal,
          discountUnitAmount: line.discountUnitAmount,
          discountAmount: line.discountAmount,
          isGift: line.isGift,
          captureSource: item.captureSource,
          // Only when this product took another option than the sale's.
          ...(() => {
            const own = pricing.lines[line.index]?.promoId;
            return line.discountAmount > 0 && own && own !== pricing.promo?.id ? { promoDiscountId: own } : {};
          })(),
        };
      }),
      subtotal: pricing.subtotal,
      discountTotal: pricing.discountTotal,
      giftTotal: pricing.giftTotal,
      roundingAmount: pricing.rounding,
      total: pricing.total,
      clientCreatedAt: new Date().toISOString(),
      ...(worker && {
        workerId: worker.applied.id,
        workerVerification: "dni_manual",
        policyId: worker.policy.id,
      }),
      ...(pricing.promo && { promoDiscountId: pricing.promo.id }),
      ...(worker && pricing.pointsRedeemed > 0 && { pointsRedeemed: pricing.pointsRedeemed }),
      document: saleDocument,
      status: "pending",
    };
    const workerName = worker?.applied.fullName;
    const points = pricing.pointsEarned;
    const redeemed = pricing.redeemTotal;

    // Always local-first: the checkout never waits on the network.
    await enqueueSale(sale);
    localSales.record({
      id: sale.id,
      items: sale.items.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    });
    await cash.countSale();
    void runSync();

    cart.clear();
    setCheckoutOpen(false);
    setSaleDocument({ type: "boleta" });
    // The worker belongs to this sale only: the next customer starts clean,
    // with a new sale uuid.
    setWorker(null);
    setPromo(null);
    setRedeem(false);
    saleUuidRef.current = null;
    // Most sales are cash — start the next one from there.
    setPaymentType("cash");
    // Its boleta / factura / proforma appears on screen as soon as it is
    // issued, with the print dialog; the basket is already clear for the
    // next customer.
    setChargedSale({
      uuid: sale.id,
      docType: saleDocument.type,
      total: sale.total,
      extra: [
        PAYMENT_TYPE_LABELS[paymentType],
        workerName
          ? `${workerName}${redeemed > 0 ? ` usó sus puntos (−${formatSoles(redeemed)})` : ""}${
              points > 0 ? `${redeemed > 0 ? " y" : ""} ganó ${points} puntos` : ""
            }`
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });
  }

  // Computed on the device: the page may have been cached offline.
  const todayKey = storeDateKey(new Date());

  // The till can't know which lot is in the cashier's hand: when the oldest
  // lot on the shelf is expired, ask to check the package before charging.
  function handleSelect(
    product: Parameters<typeof cart.addItem>[0],
    source: CaptureSource = "manual",
  ) {
    // Nothing left on the counter (the basket holds the rest): not added.
    if ((stockOf.get(product.id)?.units ?? 0) <= 0) {
      const backroom = products.find((p) => p.id === product.id)?.backroomUnits ?? 0;
      if (backroom > 0) {
        toast.warning(`${product.name}: no queda en el mostrador`, {
          id: `no-stock-${product.id}`,
          description: `Hay ${backroom} en el depósito: pásalos al mostrador para venderlos.`,
          action: { label: "Pasar al mostrador", onClick: () => router.push(`/pos/mostrador?p=${product.id}`) },
        });
      } else {
        toast.warning(`${product.name}: no queda en Corpac-Hco`, {
          id: `no-stock-${product.id}`,
          description: "Pídelo a Almacén-Home en Traslados.",
        });
      }
      return;
    }
    cart.addItem(product, source);
    const expired = shelfExpiry.find(
      (item) => item.productId === product.id && item.expiresAt < todayKey,
    );
    if (expired) {
      toast.warning(`Revisa la fecha de ${product.name}`, {
        id: `expired-${product.id}`,
        description: `Hay unidades que vencieron el ${expired.expiresAt.split("-").reverse().join("/")}. Si el envase está vencido, retíralo y no lo cobres.`,
      });
    }
  }

  const barcodes = useMemo(
    () =>
      buildBarcodeIndex({
        units: products.map((p) => ({ productId: p.id, barcode: p.barcode })),
        presentations: boxCodes,
      }),
    [products, boxCodes],
  );
  const feedback = useScanFlash();

  // A scan adds the unit to the basket. Paused while a dialog (charge,
  // worker) has the cashier's attention.
  const scanEnabled =
    !checkoutOpen && !workerDialogOpen && !redeemDialogOpen && chargedSale === null;
  const cameraSupport = useCameraSupport();
  const [cameraOpen, setCameraOpen] = useState(false);
  function handleCode(code: string, source: CaptureSource) {
    const target = barcodes.get(code);
    if (target?.kind === "unit") {
      const product = products.find((p) => p.id === target.productId);
      if (product) {
        handleSelect(product, source);
        feedback.ok();
        return;
      }
    }
    feedback.fail();
    if (target?.kind === "presentation") {
      const box = boxCodes.find((b) => b.id === target.presentationId);
      const product = products.find((p) => p.id === target.productId);
      toast.warning(`Ese es el código del ${box?.name ?? "empaque"}`, {
        id: "scan-box",
        description: `En caja se cobra por unidad: escanea ${product ? `la unidad de ${product.name}` : "la unidad"}.`,
      });
      return;
    }
    toast.error("Código no registrado", {
      id: "scan-unknown",
      description: `${code}. Búscalo por nombre y avisa al administrador para que lo registre.`,
    });
  }
  // A computer's keyboard: a code typed + Enter with nothing focused.
  useScanner(handleCode, { enabled: scanEnabled });

  function increaseQty(id: number) {
    setLineQuantity(id, (cart.items.find((i) => i.productId === id)?.quantity ?? 0) + 1);
  }

  // Never more than the shelf holds.
  function setLineQuantity(id: number, quantity: number) {
    cart.setQuantity(id, Math.min(quantity, shelfOf.get(id) ?? 0));
  }

  function decreaseQty(id: number) {
    cart.setQuantity(
      id,
      (cart.items.find((i) => i.productId === id)?.quantity ?? 0) - 1,
    );
  }

  if (cash.loading) return null;
  if (!cash.shift) return <OpenShiftPanel onOpen={cash.open} />;

  const status = (
    <>
      <ExpiryReminder items={shelfExpiry} todayKey={todayKey} />
      <CatalogAge generatedAt={catalogAt} />
      <OfflineIndicator />
      <PosHelp />
    </>
  );

  return (
    <div className="flex h-full">
      <ScanFlash flash={feedback.flash} />
      <CategorySidebar
        categories={mainCategories}
        selected={selectedCategory}
        onSelect={(id) => {
          setSelectedCategory(id);
          setChosenSub(null);
        }}
        stockedIds={stockedCategoryIds}
      />
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Search on the left; cash actions and status on the right. A plain
            row that wraps on tablets; on a phone, just the search and the
            camera (the cash actions are in the bottom bar's "Más"). */}
        <div className="flex items-center gap-2 px-3 pt-2.5 pb-1 md:flex-wrap md:gap-x-3 md:border-b md:pb-2.5">
          <SearchBar value={search} onChange={setSearch} />
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 md:ml-auto">
            <ShiftMenu shift={cash.shift} onMove={cash.move} onClose={cash.close} />
            <span aria-hidden className="hidden h-6 w-px bg-border md:block" />
            <div className="hidden items-center gap-1.5 md:flex">{status}</div>
            {cameraSupport === "supported" && (
              <CameraButton
                compact
                open={cameraOpen}
                onToggle={() => setCameraOpen((value) => !value)}
              />
            )}
          </div>
        </div>
        {cameraSupport === "supported" && cameraOpen && (
          <div className="border-b p-2">
            <CameraScanner
              onScan={(code) => {
                if (scanEnabled) handleCode(code, "scan");
              }}
              onClose={() => setCameraOpen(false)}
            />
          </div>
        )}
        <CategoryChips
          categories={mainCategories}
          selected={selectedCategory}
          onSelect={(id) => {
            setSelectedCategory(id);
            setChosenSub(null);
            // A chip shows its products, whatever was being looked at.
            setSearch("");
            setLowOnly(false);
          }}
          counts={productsPerCategory}
          total={products.length}
        />
        <div
          className={cn(
            "flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-1.5 md:flex-nowrap md:px-4 md:py-2",
            runningLow.length === 0 && "md:hidden",
          )}
        >
          {runningLow.length > 0 && (
            <>
              <button
                type="button"
                aria-pressed={showLowOnly}
                onClick={() => setLowOnly((v) => !v)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition-colors",
                  showLowOnly
                    ? "bg-yellow-200 text-yellow-900 ring-yellow-300 dark:bg-yellow-400/30 dark:text-yellow-100"
                    : "bg-yellow-50 text-yellow-800 ring-yellow-200 hover:bg-yellow-100 dark:bg-yellow-400/10 dark:text-yellow-200",
                )}
              >
                <AlertTriangleIcon className="size-4" aria-hidden />
                {runningLow.length} por acabarse
              </button>
              <StockLegend />
              <span className="hidden truncate text-xs text-muted-foreground md:inline">
                {showLowOnly ? "Mostrando solo los que se acaban. Avisa a Almacén-Home." : "Toca para verlos y avisar a Almacén-Home."}
              </span>
            </>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 md:hidden">{status}</div>
        </div>
        {subcategories.length > 0 && query.length === 0 && !showLowOnly && (
          <div
            role="group"
            aria-label="Subcategorías"
            className="flex gap-2 overflow-x-auto border-b px-4 py-2"
          >
            {[{ value: null, label: "Todas" }, ...subcategories].map((sub) => (
              <button
                key={sub.value ?? "all"}
                type="button"
                aria-pressed={selectedSub === sub.value}
                onClick={() => setChosenSub(sub.value)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  selectedSub === sub.value
                    ? "border-brand-orange bg-brand-orange text-white"
                    : "text-muted-foreground hover:bg-muted",
                )}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
        <div className="flex-1 overflow-y-auto p-3 md:p-4">
          {categories.length === 0 ? (
            <EmptyState
              icon={ShoppingBasketIcon}
              title="Aún no hay categorías"
              description="Pide al administrador que cree las categorías y los productos de Corpac-Hco."
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={ShoppingBasketIcon}
              title="Aún no hay productos en Corpac-Hco"
              description="Cuando Almacén-Home traslade mercadería a Corpac-Hco, aparecerá aquí lista para vender."
            />
          ) : visibleProducts.length === 0 ? (
            query.length > 0 ? (
              <EmptyState
                icon={SearchIcon}
                title={`Sin resultados para «${search.trim()}»`}
                description="Revisa el nombre o escanea el código del producto."
              />
            ) : (
              <EmptyState
                icon={ShoppingBasketIcon}
                title="Sin productos en Corpac-Hco en esta categoría"
                description="Cuando Almacén-Home traslade mercadería de esta categoría a Corpac-Hco, aparecerá aquí."
              />
            )
          ) : (
            <ProductGrid
              products={visibleProducts}
              stockOf={stockOf}
              quantityInCart={quantityInCart}
              onSelect={handleSelect}
            />
          )}
        </div>
        {cart.items.length > 0 && (
          // The basket on a phone: always in sight, right above the bottom bar.
          <div className="flex shrink-0 items-center gap-3 border-t bg-card px-3 py-2 md:hidden">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <ShoppingBasketIcon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 leading-tight">
              <p className="text-xs text-muted-foreground tabular-nums">
                {unitsInCart} {unitsInCart === 1 ? "producto" : "productos"}
              </p>
              <p className="font-heading text-lg font-bold tabular-nums">{formatSoles(pricing.total)}</p>
            </div>
            <Button
              onClick={() => setMobileCartOpen(true)}
              className="ml-auto h-11 rounded-full px-5 text-sm font-semibold"
            >
              Revisar cesta
            </Button>
          </div>
        )}
      </div>
      <div className="hidden w-80 shrink-0 border-l p-4 md:block">
        <CartPanel
          items={cart.items}
          pricing={pricing}
          worker={worker?.applied ?? null}
          workerNotice={workerNotice}
          onAddWorker={() => {
            setMobileCartOpen(false);
            setWorkerDialogOpen(true);
          }}
          onRemoveWorker={removeWorker}
          paymentType={paymentType}
          onPaymentTypeChange={setPaymentType}
          onIncrease={increaseQty}
          onDecrease={decreaseQty}
          onSetQuantity={setLineQuantity}
          maxQuantityOf={shelfOf}
          onRemove={cart.removeItem}
          gift={worker && giftAvailable ? { maxAmount: worker.policy.birthdayGiftMaxAmount } : null}
          onToggleGift={toggleGift}
          promoOptions={promoDiscounts}
          promo={promo}
          onSelectPromo={selectPromo}
          onLinePromo={cart.setLinePromo}
          tickets={promo ? { total: ticketsTotal, used: ticketsUsed, onToggle: toggleDiscountUnit } : null}
          discountBlocked={discount?.limitReached === "daily"}
          points={workerPoints}
          onRedeem={() => {
            setMobileCartOpen(false);
            setRedeemDialogOpen(true);
          }}
          onCancelRedeem={() => setRedeem(false)}
          onCheckout={startCheckout}
        />
      </div>
      <Sheet open={mobileCartOpen} onOpenChange={setMobileCartOpen}>
        <SheetContent side="bottom" className="h-[88dvh] rounded-t-2xl">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <ShoppingBasketIcon className="size-5 text-brand-blue" aria-hidden />
              Cesta
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-hidden px-4 pb-4">
            <CartPanel
              items={cart.items}
              pricing={pricing}
              worker={worker?.applied ?? null}
              workerNotice={workerNotice}
              onAddWorker={() => {
                setMobileCartOpen(false);
                setWorkerDialogOpen(true);
              }}
              onRemoveWorker={removeWorker}
              paymentType={paymentType}
              onPaymentTypeChange={setPaymentType}
              showTitle={false}
              onIncrease={increaseQty}
              onDecrease={decreaseQty}
              onSetQuantity={setLineQuantity}
          maxQuantityOf={shelfOf}
              onRemove={cart.removeItem}
              gift={worker && giftAvailable ? { maxAmount: worker.policy.birthdayGiftMaxAmount } : null}
              onToggleGift={toggleGift}
              promoOptions={promoDiscounts}
              promo={promo}
              onSelectPromo={selectPromo}
              onLinePromo={cart.setLinePromo}
          tickets={promo ? { total: ticketsTotal, used: ticketsUsed, onToggle: toggleDiscountUnit } : null}
              discountBlocked={discount?.limitReached === "daily"}
              points={workerPoints}
              onRedeem={() => {
                setMobileCartOpen(false);
                setRedeemDialogOpen(true);
              }}
              onCancelRedeem={() => setRedeem(false)}
              onCheckout={() => {
                setMobileCartOpen(false);
                startCheckout();
              }}
            />
          </div>
        </SheetContent>
      </Sheet>
      <SaleDocumentDialog sale={chargedSale} onClose={() => setChargedSale(null)} />
      <CheckoutDialog
        open={checkoutOpen}
        pricing={pricing}
        items={cart.items}
        workerName={worker?.applied.fullName ?? null}
        promoName={pricing.promo ? (promo?.name ?? null) : null}
        paymentType={paymentType}
        document={saleDocument}
        onDocumentChange={setSaleDocument}
        onOpenChange={setCheckoutOpen}
        onConfirm={handleConfirm}
      />
      {worker && (
        // Keyed by worker: wrong attempts don't carry over to another one.
        <RedeemPointsDialog
          key={worker.applied.id}
          open={redeemDialogOpen}
          onOpenChange={setRedeemDialogOpen}
          workerName={worker.applied.fullName}
          birthDate={worker.applied.birthDate}
          points={workerPoints?.redeemablePoints ?? 0}
          soles={redeemableSoles}
          onConfirm={() => setRedeem(true)}
        />
      )}
      <WorkerDiscountDialog
        open={workerDialogOpen}
        onOpenChange={setWorkerDialogOpen}
        onApplied={applyWorker}
      />
    </div>
  );
}
