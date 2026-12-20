import { TransferTabs } from "@/components/warehouse/transfer-tabs";

// "Nuevo traslado" and "Historial" share the title and the tabs.
export default function WarehouseTransferLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-heading text-xl font-semibold">Trasladar a un punto</h1>
      <TransferTabs />
      {children}
    </div>
  );
}
