"use client";

import * as React from "react";
import {
  Archive,
  Building2,
  History,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Server,
  Settings,
  Users,
} from "lucide-react";
import { useAuth } from "@/app/_lib/auth-context";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
} from "@repo/ui/components/sidebar";
import { NavMain, type NavItem } from "./nav-main";
import { NavUser } from "./nav-user";
import { TeamSwitcher } from "./team-switcher";

const teams = [
  {
    name: "Automate Monorepo",
    logo: <Server className="size-4" />,
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();

  const navItems: NavItem[] = [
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
    {
      title: "Requests History",
      url: "/history",
      icon: Archive,
    },
    ...(user?.role === "admin"
      ? [
          {
            title: "Portal Sync",
            url: "/sync",
            icon: RefreshCw,
          },
        ]
      : []),
    ...(user?.role === "admin"
      ? [
          {
            title: "Users",
            url: "/users",
            icon: Users,
          },
          {
            title: "Hospitals",
            url: "/hospital",
            icon: Building2,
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
    {
      title: "Settings",
      url: "/settings",
      icon: Settings,
    },
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher teams={teams} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
