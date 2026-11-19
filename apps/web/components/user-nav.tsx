"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut } from "lucide-react";
import { useAuth } from "@/context/auth-context";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

export function UserNav() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const initials = user?.username
    ? user.username.substring(0, 2).toUpperCase()
    : "OP";

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="User account menu"
        className="flex items-center gap-2 py-1 px-1.5 rounded-md border border-border bg-card hover:bg-muted transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        <Avatar className="h-6 w-6 rounded border-0">
          <AvatarFallback className="rounded bg-primary text-primary-foreground text-[10px]">
            {initials}
          </AvatarFallback>
        </Avatar>
        <span className="text-xs font-medium text-foreground hidden sm:inline max-w-32 truncate">
          {user?.username || "Account"}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56 p-1.5">
        <div className="p-2 rounded bg-background mb-1 border border-border/60">
          <p className="text-xs font-semibold text-foreground truncate">
            {user?.full_name || user?.username}
          </p>
          <div className="flex items-center justify-between mt-1 text-[11px] text-muted-foreground">
            <span>Role</span>
            <span className="font-mono font-semibold text-primary">
              {user?.role}
            </span>
          </div>
        </div>

        <DropdownMenuItem
          render={<Link href="/change-password" className="w-full" />}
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
  );
}
