"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import {
  Server,
  X,
  LayoutDashboard,
  Layers,
  Users,
  Settings,
  History,
  RefreshCw,
} from "lucide-react";

export const Sidebar: React.FC = () => {
  const { user } = useAuth();
  const { isOpen, closeSidebar } = useSidebar();
  const pathname = usePathname();

  const handleNavClick = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      closeSidebar();
    }
  };

  const navLinks = [
    {
      href: "/",
      label: "Overview",
      shortLabel: "Overview",
      icon: LayoutDashboard,
      exact: true,
      show: true,
    },
    {
      href: "/requests",
      label: "Requests Queue",
      shortLabel: "Requests",
      icon: Layers,
      exact: false,
      show: true,
    },
    {
      href: "/sync",
      label: "Portal Sync",
      shortLabel: "Sync",
      icon: RefreshCw,
      exact: false,
      show: user?.role === "admin" || user?.role === "operator",
    },
    {
      href: "/users",
      label: "IAM Directory",
      shortLabel: "Directory",
      icon: Users,
      exact: false,
      show: user?.role === "admin",
    },
    {
      href: "/logs",
      label: "Audit Logs",
      shortLabel: "Audit",
      icon: History,
      exact: false,
      show: user?.role === "admin" || user?.role === "audit",
    },
    {
      href: "/settings",
      label: "Settings",
      shortLabel: "Settings",
      icon: Settings,
      exact: false,
      show: user?.role === "admin",
    },
  ];

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-[#1d2330]/60 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          onClick={closeSidebar}
          aria-label="Close sidebar"
        />
      )}

      {/* Navigation Rail / Drawer */}
      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-40 lg:static lg:z-30 w-64 lg:w-[72px] bg-white dark:bg-[#181e28] border-r border-[#e2e2dc] dark:border-[#283244] flex flex-col shrink-0 h-dvh lg:sticky lg:top-0 transition-transform duration-200 ease-in-out ${
          isOpen
            ? "translate-x-0 shadow-2xl"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Brand Header */}
        <div className="h-14 px-3 border-b border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between lg:justify-center shrink-0">
          <Link
            href="/"
            onClick={handleNavClick}
            className="flex items-center gap-2.5 lg:justify-center group"
            title="AccessOps Provisioning Desk"
          >
            <div className="w-8 h-8 rounded-md bg-[#2f5bea] text-white flex items-center justify-center font-bold shrink-0 transition-transform group-hover:scale-105">
              <Server className="w-4 h-4" />
            </div>
            <div className="min-w-0 lg:hidden">
              <span className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight block">
                AccessOps
              </span>
              <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block -mt-0.5">
                AD & Mailbox Desk
              </span>
            </div>
          </Link>

          {/* Close button for mobile drawer */}
          <button
            type="button"
            onClick={closeSidebar}
            className="w-8 h-8 rounded-md text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] flex items-center justify-center transition lg:hidden cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 px-2 py-3 space-y-1.5 overflow-y-auto">
          {navLinks
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? pathname === item.href
                : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={handleNavClick}
                  title={item.label}
                  className={`relative flex items-center lg:flex-col lg:justify-center gap-2.5 lg:gap-1 px-3 lg:px-1 py-2 rounded-md text-xs transition min-h-[38px] lg:min-h-[50px] ${
                    isActive
                      ? "bg-[#2f5bea]/10 text-[#2f5bea] font-semibold dark:bg-[#2f5bea]/20 dark:text-[#7ba1ff] border-l-2 lg:border-l-0 lg:border-b-2 border-[#2f5bea]"
                      : "text-[#667085] dark:text-[#94a3b8] hover:bg-[#eeeee9] dark:hover:bg-[#202735] hover:text-[#1d2330] dark:hover:text-[#f3f4f6]"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? "text-[#2f5bea] dark:text-[#7ba1ff]"
                        : "text-[#667085] dark:text-[#94a3b8]"
                    }`}
                  />
                  {/* Full label on mobile drawer */}
                  <span className="lg:hidden text-xs font-medium">
                    {item.label}
                  </span>
                  {/* Compact micro-label on desktop rail */}
                  <span className="hidden lg:block text-[10px] tracking-tight leading-none text-center truncate max-w-full">
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
        </div>

        {/* Bottom Metadata */}
        <div className="p-2 border-t border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
          <div className="flex lg:flex-col items-center justify-between lg:justify-center gap-1.5 text-[10px] text-[#667085] dark:text-[#94a3b8]">
            <div
              className="flex items-center gap-1"
              title="Directory connected"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#1f8f5f]" />
              <span className="lg:hidden text-[11px] font-medium">
                AD Ready
              </span>
            </div>
            <span className="font-mono text-[9px] px-1 py-0.5 rounded bg-[#eeeee9] dark:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] uppercase tracking-wider">
              {user?.role || "Operator"}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
};
