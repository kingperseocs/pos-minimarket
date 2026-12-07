import { redirect } from "next/navigation";

// The day report is now the Excel of "Ventas realizadas"; old links land there.
export default async function LegacyDailyReportPage({ searchParams }: PageProps<"/admin/comprobantes/reporte">) {
  const { date } = await searchParams;
  redirect(typeof date === "string" ? `/admin/sales?date=${encodeURIComponent(date)}` : "/admin/sales");
}
