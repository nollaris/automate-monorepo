"use client";

import * as React from "react";
import {
  Building2,
  History,
  Inbox,
  LayoutDashboard,
  RefreshCw,
  ScrollText,
  Settings,
  Users,
  Zap,
} from "lucide-react";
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
    logo: (
      <span
        aria-hidden="true"
        className="font-heading text-xs font-bold leading-none tracking-tight"
      >
        IT
      </span>
    ),
    plan: "ระบบทะเบียนคำขอ IT",
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const canViewLogs = isAdmin || user?.role === "audit";

  const dailyItems: NavItem[] = [
    {
      title: NAV_LABELS.dashboard,
      url: "/",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: NAV_LABELS.requests,
      url: "/requests",
      icon: Inbox,
    },
    {
      title: NAV_LABELS.urgent,
      url: "/urgent",
      icon: Zap,
    },
    {
      title: NAV_LABELS.history,
      url: "/history",
      icon: History,
    },
  ];

  const masterItems: NavItem[] = isAdmin
    ? [
        {
          title: NAV_LABELS.hospital,
          url: "/hospitals",
          icon: Building2,
        },
        {
          title: NAV_LABELS.users,
          url: "/users",
          icon: Users,
        },
      ]
    : [];

  const systemItems: NavItem[] = [
    ...(isAdmin
      ? [
          {
            title: NAV_LABELS.sync,
            url: "/sync",
            icon: RefreshCw,
          },
        ]
      : []),
    ...(canViewLogs
      ? [
          {
            title: NAV_LABELS.logs,
            url: "/logs",
            icon: ScrollText,
          },
        ]
      : []),
    {
      title: NAV_LABELS.settings,
      url: "/settings",
      icon: Settings,
    },
  ];

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="border-b border-sidebar-border">
        <TeamSwitcher teams={teams} />
      </SidebarHeader>
      <SidebarContent className="gap-1 py-2">
        <NavMain label="งานประจำ" items={dailyItems} />
        <NavMain label="ข้อมูลหลัก" items={masterItems} />
        <NavMain label="ระบบ" items={systemItems} />
      </SidebarContent>
      <SidebarFooter className="border-t border-sidebar-border">
        <NavUser />
      </SidebarFooter>
    </Sidebar>
  );
}
