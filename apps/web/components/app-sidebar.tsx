"use client";

import * as React from "react";
import { Layers, LayoutDashboard, Server, Settings } from "lucide-react";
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
      title: "จัดการ",
      url: "/requests",
      icon: Layers,
      defaultOpen: true,
      items: [
        {
          title: "คิวคำขอ",
          url: "/requests",
        },
        {
          title: "งานเร่งด่วน",
          url: "/urgent",
        },
        {
          title: "ประวัติคำขอ",
          url: "/history",
        },
        ...(user?.role === "admin"
          ? [
              {
                title: "ซิงก์ข้อมูล",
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
                title: "ผู้ใช้งาน",
                url: "/users",
              },
              {
                title: "โรงพยาบาล",
                url: "/hospital",
              },
            ]
          : []),
        ...(user?.role === "admin" || user?.role === "audit"
          ? [
              {
                title: "บันทึกการใช้งาน",
                url: "/logs",
              },
            ]
          : []),
        {
          title: "ตั้งค่า",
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
