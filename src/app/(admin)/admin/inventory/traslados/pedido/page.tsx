import { redirect } from "next/navigation";

// "Pedir traslado" is now a dialog on the transfers page: old links open it.
export default function TransferRequestPage() {
  redirect("/admin/inventory/traslados?pedir=1");
}
