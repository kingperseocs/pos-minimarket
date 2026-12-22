import { cookies } from "next/headers";
import { Suspense } from "react";
import { GoalHeaderWidget } from "@/components/goals/goal-header-widget";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { AdminMobileTitle, AdminTabBar } from "@/components/layout/admin-tab-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { AppFooter } from "@/components/layout/app-footer";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { INVENTORY_TOPIC } from "@/lib/realtime-topics";
import { HeaderUserMenu } from "@/components/layout/header-user-menu";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { requirePagePermission } from "@/infrastructure/auth/guards";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePagePermission("manage");

  // Persisted by SidebarProvider itself, so the collapsed state survives
  // navigation and reloads without a flash.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AdminSidebar />
        <SidebarInset>
          <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
            {/* On a phone the sections are in the bottom bar, not behind a menu. */}
            <AdminMobileTitle />
            <SidebarTrigger className="-ml-1 hidden md:inline-flex" />
            <Separator
              orientation="vertical"
              className="mr-2 hidden data-[orientation=vertical]:h-4 md:block"
            />
            {/* Monthly sales goal, centered and visible from every admin page. */}
            <div className="flex min-w-0 flex-1 items-center justify-end md:justify-center">
              <Suspense fallback={<Skeleton className="h-9 w-20 rounded-full md:w-48 lg:w-72" />}>
                <GoalHeaderWidget />
              </Suspense>
            </div>
            <HeaderUserMenu userName={user.name ?? "Administrador"} />
          </header>
          <div className="flex-1 p-4 md:p-6">{children}</div>
          {/* Refreshes the screen the moment a transfer or request changes. */}
          <LiveRefresh />
          {/* …and the moment stock or the catalog changes on another device. */}
          <LiveRefresh topic={INVENTORY_TOPIC} />
          <AppFooter className="hidden md:flex" />
          <AdminTabBar userName={user.name ?? "Administrador"} />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
