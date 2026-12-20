"use client";

import { usePathname, useRouter } from "next/navigation";
import { DataTablePagination } from "@/components/admin/data-table-pagination";

// The page lives in the address (?pagina=2), so it survives a reload and
// the back button.
export function TransferHistoryPagination(props: {
  page: number;
  pageCount: number;
  pageSize: number;
  total: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <DataTablePagination
      {...props}
      itemLabel="traslados"
      onPageChange={(page) => {
        const href = page > 1 ? `${pathname}?pagina=${page}` : pathname;
        router.push(href as Parameters<typeof router.push>[0]);
      }}
    />
  );
}
