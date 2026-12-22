import { redirect } from "next/navigation";

// Comprobantes now lives inside Ventas: old links and bookmarks land there,
// keeping their filters.
export default async function LegacyDocumentsPage({ searchParams }: PageProps<"/admin/comprobantes">) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(key, value);
  }
  const query = params.toString();
  redirect(query ? `/admin/sales?${query}` : "/admin/sales");
}
