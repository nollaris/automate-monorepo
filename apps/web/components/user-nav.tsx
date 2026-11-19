"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/context/auth-context";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

export function UserNav() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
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
        className="flex items-center gap-2 py-1 px-1.5 rounded-md border border-border hover:bg-muted transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="w-6 h-6 rounded bg-primary text-primary-foreground font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <span className="text-xs font-medium text-foreground hidden sm:inline max-w-30 truncate">
          {user?.username || "Account"}
        </span>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56 p-1.5">
        <div className="p-2 rounded bg-background mb-1">
          <p className="font-semibold text-foreground truncate">
            {user?.full_name || user?.username}
          </p>
          <div className="flex items-center justify-between mt-1 text-[11px] text-muted-foreground">
            <span>Role:</span>
            <span className="font-mono font-semibold uppercase text-primary">
              {user?.role}
            </span>
          </div>
        </div>

        <DropdownMenuItem
          render={<Link href="/change-password" className="w-full" />}
        >
          <KeyRound className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Change Password</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <div className="py-1 px-1">
          <span className="block px-1 pb-1 text-[11px] font-medium text-muted-foreground">
            Theme
          </span>
          <div className="grid grid-cols-3 gap-1 bg-background p-0.5 rounded border border-border">
            {(
              [
                { value: "light", label: "Light", icon: Sun },
                { value: "dark", label: "Dark", icon: Moon },
                { value: "system", label: "Auto", icon: Monitor },
              ] as const
            ).map(({ value, label, icon: Icon }) => {
              const isActive = theme === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTheme(value)}
                  className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isActive
                      ? "bg-primary text-primary-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                  title={`Switch to ${label} theme`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuItem variant="destructive" onClick={handleLogout}>
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
