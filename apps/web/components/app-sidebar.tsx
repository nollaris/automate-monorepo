"use client";

import * as React from "react";
import {
  History,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Server,
  Settings,
  Users,
} from "lucide-react";
import { useAuth } from "@/context/auth-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@repo/ui/components/sidebar";
import { NavMain, type NavItem } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { TeamSwitcher } from "@/components/team-switcher";

const teams = [
  {
    name: "AccessOps",
    logo: <Server className="size-4" />,
    plan: "Provisioning Desk",
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();

  const provisioningItems: NavItem[] = [
    {
      title: "Overview",
      url: "/",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: "Requests Queue",
      url: "/requests",
      icon: Layers,
    },
    ...(user?.role === "admin" || user?.role === "operator"
      ? [
          {
            title: "Portal Sync",
            url: "/sync",
            icon: RefreshCw,
          },
        ]
      : []),
  ];

  const adminItems: NavItem[] = [
    ...(user?.role === "admin"
      ? [
          {
            title: "Users",
            url: "/users",
            icon: Users,
          },
        ]
      : []),
    ...(user?.role === "admin" || user?.role === "audit"
      ? [
          {
            title: "Audit Logs",
            url: "/logs",
            icon: History,
          },
        ]
      : []),
    ...(user?.role === "admin"
      ? [
          {
            title: "Settings",
            url: "/settings",
            icon: Settings,
          },
        ]
      : []),
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher teams={teams} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain label="Provisioning" items={provisioningItems} />
        <NavMain label="Administration" items={adminItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
