"use client";

import * as React from "react";
import Link from "next/link";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@repo/ui/components/sidebar";

export interface TeamItem {
  name: string;
  logo: React.ReactNode;
  plan?: string;
}

export function TeamSwitcher({ teams }: { teams: TeamItem[] }) {
  const { setOpenMobile } = useSidebar();
  const activeTeam = teams[0];

  if (!activeTeam) {
    return null;
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size="lg"
          tooltip={activeTeam.name}
          render={<Link href="/" onClick={() => setOpenMobile(false)} />}
        >
          <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            {activeTeam.logo}
          </div>
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">{activeTeam.name}</span>
            {activeTeam.plan && (
              <span className="truncate text-xs">{activeTeam.plan}</span>
            )}
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
