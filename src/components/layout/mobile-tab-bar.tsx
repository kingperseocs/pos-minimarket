"use client";

import { LayoutGridIcon, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  getShiftUi,
  getShiftUiOnServer,
  subscribeShiftUi,
} from "@/components/pos/shift-ui-store";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";
import { FireModeToggle } from "./fire-mode-toggle";
import { LogoutButton } from "./logout-button";

export type MobileTab = {
  href: string;
  label: string;
  icon: LucideIcon;
  // Things waiting there (transfers to check, requests to prepare).
  badge?: number;
  // An area's home ("/admin") matches only itself, not the pages under it.
  exact?: boolean;
};

export type MobileAction = {
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "warning";
};

export function isTabActive(tab: Pick<MobileTab, "href" | "exact">, pathname: string) {
  return pathname === tab.href || (!tab.exact && pathname.startsWith(`${tab.href}/`));
}

// The phone's navigation, always at the bottom under the thumb (no hamburger
// menu): two options, the area's main task raised in the middle, one more
// option and "Más", which opens everything else as big tiles. From tablets up
// each area keeps its own menu and this bar is gone. Its height is the
// --tab-bar-h variable (globals.css), for whatever has to float above it.
export function MobileTabBar({
  label,
  start,
  center,
  end,
  links,
  actions = [],
  userName,
  roleLabel,
  children,
}: {
  label: string;
  start: [MobileTab, MobileTab];
  center: MobileTab;
  end: MobileTab;
  // Everything else, inside "Más".
  links: (MobileTab & { external?: boolean })[];
  actions?: MobileAction[];
  userName: string;
  roleLabel: string;
  // Extra controls of the area, inside "Más" (e.g. "Marcar salida").
  children?: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // "Cerrar caja ahora", inside the logout question, opens the cash panel:
  // this sheet steps aside.
  const { request } = useSyncExternalStore(subscribeShiftUi, getShiftUi, getShiftUiOnServer);
  const [seenRequest, setSeenRequest] = useState(request?.at ?? 0);
  if (request && request.at !== seenRequest) {
    setSeenRequest(request.at);
    setOpen(false);
  }

  // A page can hang from a tab and be listed in "Más" too (the transfers'
  // history): then the tab lights up, not both.
  const moreActive =
    ![...start, center, end].some((tab) => isTabActive(tab, pathname)) &&
    links.some((link) => !link.external && isTabActive(link, pathname));
  const moreBadge = links.reduce((sum, link) => sum + (link.badge ?? 0), 0);
  const CenterIcon = center.icon;
  const centerActive = isTabActive(center, pathname);

  return (
    <>
      <nav
        aria-label={label}
        className="sticky bottom-0 z-40 grid h-(--tab-bar-h) shrink-0 grid-cols-5 items-stretch border-t bg-card pb-[env(safe-area-inset-bottom,0px)] shadow-[0_-4px_16px_rgb(15_31_63/0.06)] md:hidden"
      >
        {start.map((tab) => (
          <TabLink key={tab.href} tab={tab} active={isTabActive(tab, pathname)} />
        ))}
        <Link
          href={center.href}
          aria-current={centerActive ? "page" : undefined}
          className={cn(
            "group flex flex-col items-center justify-end gap-0.5 pb-1.5 text-[11px] outline-none",
            centerActive ? "font-bold text-primary" : "font-medium text-muted-foreground",
          )}
        >
          <span className="relative -mt-5 flex size-13 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-card transition-transform group-focus-visible:ring-ring group-active:scale-95">
            <CenterIcon className="size-6" aria-hidden />
            <TabBadge count={center.badge} className="-top-0.5 -right-0.5" />
          </span>
          {center.label}
        </Link>
        <TabLink tab={end} active={isTabActive(end, pathname)} />
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          className={tabClass(moreActive)}
        >
          <TabContent icon={LayoutGridIcon} label="Más" badge={moreBadge} active={moreActive} />
        </button>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85dvh] gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom,0px)] md:hidden"
        >
          <SheetHeader className="flex-row items-center gap-3 border-b pr-12">
            <Avatar>
              <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
                {initials(userName)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <SheetTitle className="truncate font-semibold">{userName}</SheetTitle>
              <SheetDescription className="text-xs">{roleLabel}</SheetDescription>
            </div>
          </SheetHeader>
          <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
            {actions.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {actions.map(({ label: text, icon: Icon, onSelect, tone }) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelect();
                    }}
                    className={cn(
                      "flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-2 text-center text-xs leading-tight font-semibold transition-colors active:bg-muted",
                      tone === "warning" &&
                        "border-amber-500 bg-amber-50 text-amber-900 active:bg-amber-100 dark:bg-amber-500/10 dark:text-amber-200",
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                    {text}
                  </button>
                ))}
              </div>
            )}
            {links.length > 0 && (
              <div className="grid grid-cols-4 gap-x-1 gap-y-3">
                {links.map((link) => {
                  const active = !link.external && isTabActive(link, pathname);
                  const Icon = link.icon;
                  const content = (
                    <>
                      <span
                        className={cn(
                          "relative flex size-12 items-center justify-center rounded-2xl transition-colors",
                          active
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground",
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                        <TabBadge count={link.badge} className="-top-1 -right-1" />
                      </span>
                      <span className="w-full text-[11px] leading-tight font-medium break-words">
                        {link.label}
                      </span>
                    </>
                  );
                  const className =
                    "flex min-w-0 flex-col items-center gap-1.5 rounded-xl py-1 text-center outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-muted";
                  return link.external ? (
                    <a
                      key={link.href}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={className}
                    >
                      {content}
                    </a>
                  ) : (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={className}
                    >
                      {content}
                    </Link>
                  );
                })}
              </div>
            )}
            <div className="flex items-center gap-2 border-t pt-3">
              {children}
              <FireModeToggle className="ml-auto size-10" />
              <LogoutButton className="h-10" />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

const tabClass = (active: boolean) =>
  cn(
    "flex min-w-0 flex-col items-center justify-end gap-0.5 pb-1.5 text-[11px] font-medium outline-none transition-colors focus-visible:bg-muted active:bg-muted",
    active ? "font-semibold text-primary" : "text-muted-foreground",
  );

function TabLink({ tab, active }: { tab: MobileTab; active: boolean }) {
  return (
    <Link href={tab.href} aria-current={active ? "page" : undefined} className={tabClass(active)}>
      <TabContent icon={tab.icon} label={tab.label} badge={tab.badge} active={active} />
    </Link>
  );
}

function TabContent({
  icon: Icon,
  label,
  badge,
  active,
}: {
  icon: LucideIcon;
  label: string;
  badge?: number;
  active: boolean;
}) {
  return (
    <>
      <span
        className={cn(
          "relative flex h-7 w-12 items-center justify-center rounded-full transition-colors",
          active && "bg-secondary",
        )}
      >
        <Icon className="size-5" aria-hidden />
        <TabBadge count={badge} className="-top-1 right-0" />
      </span>
      <span className="max-w-full truncate px-0.5">{label}</span>
    </>
  );
}

function TabBadge({ count = 0, className }: { count?: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "absolute flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-card",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
      <span className="sr-only"> por revisar</span>
    </span>
  );
}
