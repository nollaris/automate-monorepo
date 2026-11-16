"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useAuth } from "@/context/auth-context";

export function UserNav() {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const initials = user?.username
    ? user.username.substring(0, 2).toUpperCase()
    : "OP";

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    setIsOpen(false);
    await logout();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label="User account menu"
        className="flex items-center gap-2 py-1 px-1.5 rounded-md border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] dark:hover:bg-[#202735] transition cursor-pointer"
      >
        <div className="w-6 h-6 rounded bg-[#2f5bea] text-white font-mono text-[10px] font-bold flex items-center justify-center shrink-0">
          {initials}
        </div>
        <span className="text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] hidden sm:inline max-w-30 truncate">
          {user?.username || "Account"}
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] shadow-lg p-1.5 z-30 text-xs">
          <div className="p-2 rounded bg-[#f6f6f3] dark:bg-[#202735] mb-1">
            <p className="font-semibold text-[#1d2330] dark:text-[#f3f4f6] truncate">
              {user?.full_name || user?.username}
            </p>
            <div className="flex items-center justify-between mt-1 text-[11px] text-[#667085] dark:text-[#94a3b8]">
              <span>Role:</span>
              <span className="font-mono font-semibold uppercase text-[#2f5bea] dark:text-[#7ba1ff]">
                {user?.role}
              </span>
            </div>
          </div>

          <div className="space-y-0.5 py-1">
            <Link
              href="/change-password"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-2 py-1.5 rounded text-[#1d2330] dark:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#667085] dark:text-[#94a3b8]" />
              <span>Change Password</span>
            </Link>
          </div>

          <div className="py-1.5 px-1 border-t border-[#e2e2dc] dark:border-[#283244]">
            <span className="block px-1 pb-1 text-[11px] font-medium text-[#667085] dark:text-[#94a3b8]">
              Theme
            </span>
            <div className="grid grid-cols-3 gap-1 bg-[#f6f6f3] dark:bg-[#11151c] p-0.5 rounded border border-[#e2e2dc] dark:border-[#283244]">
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
                    className={`flex items-center justify-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium transition cursor-pointer ${
                      isActive
                        ? "bg-[#2f5bea] text-white font-semibold"
                        : "text-[#667085] dark:text-[#94a3b8] hover:text-[#1d2330] dark:hover:text-[#f3f4f6]"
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

          <div className="pt-1 border-t border-[#e2e2dc] dark:border-[#283244]">
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-[#dc2626] hover:bg-[#dc2626]/10 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
