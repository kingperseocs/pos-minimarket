import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { LogoutButton } from "./logout-button";

// Who is logged in, top-right of the admin header (name and role, then the
// way out). On phones only the avatar and the button.
export function HeaderUserMenu({ userName }: { userName: string }) {
  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <Avatar size="sm" className="ring-2 ring-primary/15">
        <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
          {initials(userName)}
        </AvatarFallback>
      </Avatar>
      <div className="hidden max-w-48 leading-tight md:grid">
        <span className="truncate text-sm font-semibold uppercase">{userName}</span>
        <span className="truncate text-xs text-muted-foreground uppercase">Administrador</span>
      </div>
      <LogoutButton />
    </div>
  );
}
