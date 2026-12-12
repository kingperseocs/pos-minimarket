import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { initials } from "@/lib/initials";
import { FireModeToggle } from "./fire-mode-toggle";
import { LogoutButton } from "./logout-button";
import { Suspense } from "react";
import { LowStockBell } from "./low-stock-bell";
import { NotificationsBell } from "./notifications-bell";

// Top-right of the admin header: the notifications bell, then who is logged
// in (name and role), the "modo bombero" flame and the way out. On phones
// only the icons, the avatar and the button.
export function HeaderUserMenu({ userName }: { userName: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <Suspense fallback={<NotificationsBell />}>
        <LowStockBell />
      </Suspense>
      <Separator orientation="vertical" className="data-[orientation=vertical]:h-6" />
      <Avatar size="sm" className="ring-2 ring-primary/15">
        <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
          {initials(userName)}
        </AvatarFallback>
      </Avatar>
      <div className="hidden max-w-48 leading-tight md:grid">
        <span className="truncate text-sm font-semibold uppercase">{userName}</span>
        <span className="truncate text-xs text-muted-foreground uppercase">Administrador</span>
      </div>
      <FireModeToggle />
      <LogoutButton />
    </div>
  );
}
