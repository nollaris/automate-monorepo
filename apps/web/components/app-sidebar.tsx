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
  Zap,
} from "lucide-react";
import { useAuth } from "@/providers/auth-provider";
import { APP_NAME } from "@/config/navigation";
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
      title: "แดชบอร์ด",
      url: "/",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: "คิวคำขอ",
      url: "/requests",
      icon: Layers,
    },
    {
      title: "งานเร่งด่วน",
      url: "/urgent",
      icon: Zap,
    },
    {
      title: "ประวัติคำขอ",
      url: "/history",
      icon: Archive,
    },
    ...(user?.role === "admin"
      ? [
          {
            title: "ซิงก์ข้อมูล",
            url: "/sync",
            icon: RefreshCw,
          },
        ]
      : []),
    ...(user?.role === "admin"
      ? [
          {
            title: "ผู้ใช้งาน",
            url: "/users",
            icon: Users,
          },
          {
            title: "โรงพยาบาล",
            url: "/hospital",
            icon: Building2,
          },
        ]
      : []),
    ...(user?.role === "admin" || user?.role === "audit"
      ? [
          {
            title: "บันทึกการใช้งาน",
            url: "/logs",
            icon: History,
          },
        ]
      : []),
    {
      title: "ตั้งค่า",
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
