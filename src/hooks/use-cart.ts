"use client";

import { useMemo, useState } from "react";
import type { CartItem } from "@/types";
import {
  type CaptureSource,
  mergeCaptureSources,
} from "@/domain/value-objects/capture-source";
import { round2 } from "@/domain/value-objects/money";

// A kiosk line never needs more units than this; keeps typos (1000) out.
export const MAX_LINE_QUANTITY = 100;

export function clampLineQuantity(quantity: number): number {
  return Math.min(MAX_LINE_QUANTITY, Math.max(0, Math.trunc(quantity)));
}

export function useCart() {
  const [items, setItems] = useState<CartItem[]>([]);

  function addItem(product: {
    id: number;
    name: string;
    priceSale: number;
  }, source: CaptureSource = "manual") {
    setItems((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: clampLineQuantity(item.quantity + 1),
                captureSource: mergeCaptureSources([item.captureSource, source]) ?? source,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unitPrice: product.priceSale,
          quantity: 1,
          isGift: false,
          captureSource: source,
        },
      ];
    });
  }

  function setQuantity(productId: number, requested: number) {
    const quantity = clampLineQuantity(requested);
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.productId === productId ? { ...item, quantity } : item,
      ),
    );
  }

  // Only one line holds the birthday gift.
  function setGift(productId: number | null) {
    setItems((prev) =>
      prev.map((item) => ({ ...item, isGift: item.productId === productId })),
    );
  }

  function removeItem(productId: number) {
    setItems((prev) => prev.filter((item) => item.productId !== productId));
  }

  function clear() {
    setItems([]);
  }

  const total = useMemo(
    () =>
      round2(
        items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0),
      ),
    [items],
  );

  return { items, addItem, setQuantity, setGift, removeItem, clear, total };
}
