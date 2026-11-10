"use client";

import React, { useState, useRef, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ThemeToggle } from "./theme-toggle";
import { Menu, KeyRound, LogOut, ChevronRight } from "lucide-react";

export const Header: React.FC = () => {
  const { user, logout } = useAuth();
  const { toggleSidebar } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const initials = user?.username
    ? user.username.substring(0, 2).toUpperCase()
    : "OP";

  // Section Name mapping
  const getSectionName = () => {
    if (pathname === "/") return "Dashboard Overview";
    if (pathname.startsWith("/requests")) return "Requests Queue";
    if (pathname.startsWith("/sync")) return "Portal Sync";
    if (pathname.startsWith("/users")) return "IAM Directory";
    if (pathname.startsWith("/logs")) return "Audit Logs";
    if (pathname.startsWith("/settings")) return "Settings";
    return "Desk";
  };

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
    <header className="bg-white dark:bg-[#181e28] border-b border-[#e2e2dc] dark:border-[#283244] h-14 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20 transition-colors">
      {/* Mobile Hamburger Button & Path Indicator */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleSidebar}
          className="lg:hidden w-8 h-8 rounded-md border border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3] dark:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] flex items-center justify-center transition cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-[#667085] dark:text-[#94a3b8] font-medium hidden sm:inline">
            AccessOps
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-[#e2e2dc] dark:text-[#283244] hidden sm:inline" />
          <span className="text-[#1d2330] dark:text-[#f3f4f6] font-semibold tracking-tight">
            {getSectionName()}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Context indicators for AD & Mailbox */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono font-medium text-[#667085] dark:text-[#94a3b8] bg-[#eeeee9] dark:bg-[#202735] px-2 py-0.5 rounded">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#2f5bea]" />
          <span>AD</span>
          <span className="text-[#e2e2dc] dark:text-[#283244]">/</span>
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#7a4fd6]" />
          <span>Mailbox</span>
        </div>

        {/* Theme Toggle Button */}
        <ThemeToggle />

        {/* User Profile Trigger */}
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
            <span className="text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] hidden sm:inline max-w-[120px] truncate">
              {user?.username || "Account"}
            </span>
          </button>

          {/* User Dropdown */}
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
      </div>
    </header>
  );
};
