"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, KeyRound, LogOut } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@repo/ui/components/sidebar";

export function NavUser() {
  const { user, logout } = useAuth();
  const { setOpenMobile } = useSidebar();
  const router = useRouter();

  const initials = user?.username
    ? user.username.substring(0, 2).toUpperCase()
    : "OP";

  const handleLogout = async () => {
    setOpenMobile(false);
    await logout();
    router.replace("/login");
    router.refresh();
  };

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                tooltip={user?.full_name || user?.username || "Account"}
                className="data-[popup-open]:bg-sidebar-accent data-[popup-open]:text-sidebar-accent-foreground"
              />
            }
          >
            <Avatar className="h-8 w-8 rounded-md shrink-0">
              <AvatarFallback className="rounded-md bg-primary text-primary-foreground text-xs">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-xs leading-tight group-data-[collapsible=icon]/sidebar:hidden">
              <span className="truncate font-semibold text-sidebar-foreground">
                {user?.full_name || user?.username || "Account"}
              </span>
              <span className="truncate text-[11px] font-mono text-muted-foreground">
                {user?.role || "operator"}
              </span>
            </div>
            <ChevronsUpDown className="ml-auto size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]/sidebar:hidden" />
          </DropdownMenuTrigger>

          <DropdownMenuContent
            className="w-56 rounded-md p-1.5"
            align="end"
            sideOffset={6}
          >
            <div className="flex items-center gap-2 p-2 rounded bg-background mb-1 border border-border/60">
              <Avatar className="h-7 w-7 rounded-md shrink-0">
                <AvatarFallback className="rounded-md bg-primary text-primary-foreground text-[11px]">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="grid flex-1 text-left text-xs leading-tight min-w-0">
                <span className="truncate font-semibold text-foreground">
                  {user?.full_name || user?.username}
                </span>
                <span className="truncate text-[11px] font-mono text-primary">
                  {user?.role}
                </span>
              </div>
            </div>

            <DropdownMenuItem
              render={
                <Link
                  href="/change-password"
                  className="w-full"
                  onClick={() => setOpenMobile(false)}
                />
              }
            >
              <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
              <span>Change password</span>
            </DropdownMenuItem>

            <DropdownMenuSeparator />

            <DropdownMenuItem variant="destructive" onClick={handleLogout}>
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
