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
          className="rounded-[var(--radius-panel)] hover:bg-sidebar-accent"
          render={<Link href="/" onClick={() => setOpenMobile(false)} />}
        >
          <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-[var(--radius-panel)] border-l-2 border-l-primary bg-primary/10 text-primary">
            {activeTeam.logo}
          </div>
          <div className="grid flex-1 text-left leading-tight">
            <span className="truncate font-heading text-sm font-semibold text-sidebar-foreground">
              {activeTeam.name}
            </span>
            {activeTeam.plan && (
              <span className="truncate text-xs text-muted-foreground">
                {activeTeam.plan}
              </span>
            )}
          </div>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
