"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isInCatalog, type LocalSale, unitsSoldOutsideCatalog } from "@/domain/services/local-sales";
import { listPendingSales } from "@/infrastructure/offline/queue";
import { subscribeSyncEngine } from "@/infrastructure/offline/sync-engine";

// Sales charged on this screen, so the shelf badges drop right after each
// sale (also offline). Once a sale reaches the server the catalog is
// refreshed; when the new snapshot includes it, it is forgotten here.
export function useLocalSales(catalogAt: string) {
  const router = useRouter();
  const [sales, setSales] = useState<LocalSale[]>([]);
  const catalogAtMs = Date.parse(catalogAt);

  const record = useCallback((sale: Omit<LocalSale, "syncedAt">) => {
    setSales((current) => [...current, { ...sale, syncedAt: null }]);
  }, []);

  // After every sync run: the sales no longer queued were accepted.
  useEffect(() => {
    const unsubscribe = subscribeSyncEngine(() => {
      void listPendingSales().then((pending) => {
        const queued = new Set(pending.map((s) => s.id));
        const now = Date.now();
        let newlySynced = false;
        setSales((current) => {
          const next = current.map((s) => {
            if (s.syncedAt !== null || queued.has(s.id)) return s;
            newlySynced = true;
            return { ...s, syncedAt: now };
          });
          return newlySynced ? next : current;
        });
        if (newlySynced) router.refresh();
      });
    });
    return () => {
      unsubscribe();
    };
  }, [router]);

  // A fresher snapshot already counts the older ones: they are ignored (a
  // till session holds a few dozen sales at most, so they are not pruned).
  const pending = useMemo(() => sales.filter((s) => !isInCatalog(s, catalogAtMs)), [sales, catalogAtMs]);

  const soldOutsideCatalog = useMemo(() => unitsSoldOutsideCatalog(pending, catalogAtMs), [pending, catalogAtMs]);
  return { record, soldOutsideCatalog };
}
