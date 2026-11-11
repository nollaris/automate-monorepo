"use client";

import React from "react";
import { useSidebar } from "@/context/SidebarContext";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./theme-toggle";
import { UserNav } from "./user-nav";
import { Menu, ChevronRight } from "lucide-react";

export function SiteHeader() {
  const { toggleSidebar } = useSidebar();
  const pathname = usePathname();

  const getSectionName = () => {
    if (pathname === "/") return "Dashboard Overview";
    if (pathname.startsWith("/requests")) return "Requests Queue";
    if (pathname.startsWith("/sync")) return "Portal Sync";
    if (pathname.startsWith("/users")) return "IAM Directory";
    if (pathname.startsWith("/logs")) return "Audit Logs";
    if (pathname.startsWith("/settings")) return "Settings";
    return "Desk";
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

        {/* User Navigation Dropdown */}
        <UserNav />
      </div>
    </header>
  );
}
