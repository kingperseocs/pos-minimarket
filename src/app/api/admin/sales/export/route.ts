import { dailyReportUseCase } from "@/application/use-cases/e-invoicing/daily-report";
import { listSaleDocumentsUseCase } from "@/application/use-cases/e-invoicing/list-sale-documents";
import { storeDateKey, storeDayRange } from "@/domain/value-objects/store-time";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { eInvoicingDeps } from "@/infrastructure/deps";
import { buildXlsxBook, xlsxResponse } from "@/infrastructure/export/xlsx";
import { saleDocumentRepository, saleRepository } from "@/infrastructure/repositories";
import { buildSalesReportSheets } from "@/lib/sales-report";
import { parseSalesFilters } from "@/lib/sales-filters";

// "Ventas realizadas" as Excel, for the day and filters on screen: a summary
// (till and SUNAT), one row per sale and one per product sold.
export async function GET(request: Request) {
  const admin = await userWithPermission("manage");
  if (!admin) return new Response("No autorizado", { status: 401 });

  const today = storeDateKey(new Date());
  const filters = parseSalesFilters(Object.fromEntries(new URL(request.url).searchParams), today);
  const { from, to } = storeDayRange(filters.date);

  const [all, sales, report] = await Promise.all([
    listSaleDocumentsUseCase(saleDocumentRepository, { from, to, docType: filters.docType }),
    saleRepository.findByDateRange(from, to),
    dailyReportUseCase(eInvoicingDeps, filters.date),
  ]);
  const documents = filters.status ? all.filter((d) => d.status === filters.status) : all;

  const workbook = await buildXlsxBook(
    buildSalesReportSheets({ documents, sales, motor: report.motor, motorError: report.motorError }),
  );
  const suffix = [filters.docType, filters.status].filter(Boolean).join("-");
  return xlsxResponse(workbook, `ventas-${filters.date}${suffix ? `-${suffix}` : ""}`);
}
