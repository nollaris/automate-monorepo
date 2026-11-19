"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/context/auth-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@repo/ui/components/sidebar";
import { NavMain, type NavItem } from "./nav-main";
import { NavUser } from "./nav-user";
import {
  Server,
  LayoutDashboard,
  Layers,
  Users,
  Settings,
  History,
  RefreshCw,
} from "lucide-react";

export function AppSidebar() {
  const { user } = useAuth();
  const { setOpenMobile } = useSidebar();

  const provisioningItems: NavItem[] = [
    {
      href: "/",
      label: "Overview",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      href: "/requests",
      label: "Requests Queue",
      icon: Layers,
    },
    ...(user?.role === "admin" || user?.role === "operator"
      ? [
          {
            href: "/sync",
            label: "Portal Sync",
            icon: RefreshCw,
          },
        ]
      : []),
  ];

  const adminItems: NavItem[] = [
    ...(user?.role === "admin"
      ? [
          {
            href: "/users",
            label: "IAM Directory",
            icon: Users,
          },
        ]
      : []),
    ...(user?.role === "admin" || user?.role === "audit"
      ? [
          {
            href: "/logs",
            label: "Audit Logs",
            icon: History,
          },
        ]
      : []),
    ...(user?.role === "admin"
      ? [
          {
            href: "/settings",
            label: "Settings",
            icon: Settings,
          },
        ]
      : []),
  ];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="AccessOps Provisioning Desk"
              render={
                <Link href="/" onClick={() => setOpenMobile(false)} />
              }
            >
              <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground shrink-0">
                <Server className="size-4" />
              </div>
              <div className="grid flex-1 text-left text-xs leading-tight group-data-[collapsible=icon]/sidebar:hidden">
                <span className="truncate font-semibold text-sidebar-foreground">
                  AccessOps
                </span>
                <span className="truncate text-[11px] text-muted-foreground">
                  Provisioning Desk
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <NavMain label="Provisioning" items={provisioningItems} />
        <NavMain label="Administration" items={adminItems} />
      </SidebarContent>

      <SidebarFooter>
        <NavUser />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
