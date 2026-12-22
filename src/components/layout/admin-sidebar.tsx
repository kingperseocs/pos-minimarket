"use client";

import { ExternalLinkIcon, GlobeIcon, StoreIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { ADMIN_NAV, LANDING_URL } from "./admin-nav";
import { AREAS } from "./area-links";
import { isTabActive } from "./mobile-tab-bar";

export function AdminSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      {/* Same height as the page header (h-14), so their bottom lines meet. */}
      <SidebarHeader className="h-14 justify-center border-b border-sidebar-border py-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              render={<Link href="/admin" />}
              tooltip="Naveguz · Administración"
              className="h-11 hover:bg-transparent active:bg-transparent"
            >
              {/* The store's logo (the one on its receipts); collapsed, an icon. */}
              <Image
                src="/naveguz.png"
                alt="Naveguz"
                width={1157}
                height={314}
                priority
                className="h-9 w-auto rounded-lg bg-white px-2 py-1 shadow-sm group-data-[collapsible=icon]:hidden"
              />
              <div className="hidden aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground group-data-[collapsible=icon]:flex">
                <StoreIcon className="size-4" />
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-white/60">Gestión</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {ADMIN_NAV.map((item) => {
                const active = isTabActive(item, pathname);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.label}
                      render={<Link href={item.href} />}
                      className="relative h-9 transition-[width,height,padding,background-color,color] duration-150 before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-sidebar-primary before:opacity-0 before:transition-opacity text-white/85 hover:text-white data-active:bg-sidebar-accent data-active:font-semibold data-active:text-white data-active:before:opacity-100 group-data-[collapsible=icon]:before:hidden [&>svg]:transition-transform hover:[&>svg]:translate-x-0.5"
                    >
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel className="text-white/60">Ir a</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {AREAS.filter((area) => area.permission !== "manage").map(
                (area) => (
                  <SidebarMenuItem key={area.href}>
                    <SidebarMenuButton
                      tooltip={area.label}
                      render={<Link href={area.href} />}
                      className="h-9 text-white/85 hover:text-white"
                    >
                      <area.icon />
                      <span>{area.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ),
              )}
              <SidebarMenuItem>
                <SidebarMenuButton
                  tooltip="Sitio web"
                  render={
                    <a href={LANDING_URL} target="_blank" rel="noopener noreferrer" />
                  }
                  className="h-9 text-white/85 hover:text-white"
                >
                  <GlobeIcon />
                  <span>Sitio web</span>
                  <ExternalLinkIcon className="ml-auto size-3.5 opacity-60" />
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}
