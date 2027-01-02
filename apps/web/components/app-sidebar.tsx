"use client";

import * as React from "react";
import { Layers, LayoutDashboard, Server, Settings } from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { APP_NAME, NAV_LABELS } from "@/config/navigation";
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
    name: APP_NAME,
    logo: <Server className="size-4" />,
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();

  const navItems: NavItem[] = [
    {
      title: NAV_LABELS.dashboard,
      url: "/",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: "จัดการ",
      url: "/requests",
      icon: Layers,
      defaultOpen: true,
      items: [
        {
          title: NAV_LABELS.requests,
          url: "/requests",
        },
        {
          title: NAV_LABELS.urgent,
          url: "/urgent",
        },
        {
          title: NAV_LABELS.history,
          url: "/history",
        },
        ...(user?.role === "admin"
          ? [
              {
                title: NAV_LABELS.sync,
                url: "/sync",
              },
            ]
          : []),
      ],
    },
    {
      title: "ระบบ",
      url: "/settings",
      icon: Settings,
      defaultOpen: true,
      items: [
        ...(user?.role === "admin"
          ? [
              {
                title: NAV_LABELS.users,
                url: "/users",
              },
              {
                title: NAV_LABELS.hospital,
                url: "/hospitals",
              },
            ]
          : []),
        ...(user?.role === "admin" || user?.role === "audit"
          ? [
              {
                title: NAV_LABELS.logs,
                url: "/logs",
              },
            ]
          : []),
        {
          title: NAV_LABELS.settings,
          url: "/settings",
        },
      ],
    },
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher teams={teams} />
      </SidebarHeader>
      <SidebarContent>
        <NavMain label="ภาพรวม" items={navItems} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
