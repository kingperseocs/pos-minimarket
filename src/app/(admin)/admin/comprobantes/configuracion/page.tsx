import { redirect } from "next/navigation";

// Moved to /admin/sales/configuracion.
export default function LegacySettingsPage() {
  redirect("/admin/sales/configuracion");
}
