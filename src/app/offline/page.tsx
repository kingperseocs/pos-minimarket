import type { Metadata } from "next";
import { OfflineScreen } from "@/components/layout/offline-screen";

export const metadata: Metadata = { title: "Sin conexión · NavExpress" };

// The service worker serves this page (precached) when a screen that was
// never opened on this device is asked for without internet. The address
// bar keeps the screen that was asked for, so "Reintentar" goes there.
export default function OfflinePage() {
  return <OfflineScreen />;
}
