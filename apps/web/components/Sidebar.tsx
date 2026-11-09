"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { Shield, X, LayoutDashboard, ListChecks, Users, Settings, Logs, RefreshCw } from "lucide-react";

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
      label: "Dashboard",
      icon: LayoutDashboard,
      exact: true,
      show: true,
    },
    {
      href: "/requests",
      label: "Access Requests",
      icon: ListChecks,
      exact: false,
      show: true,
    },
    {
      href: "/sync",
      label: "Sync Portal",
      icon: RefreshCw,
      exact: false,
      show: user?.role === "admin" || user?.role === "operator",
    },
    {
      href: "/users",
      label: "User Management",
      icon: Users,
      exact: false,
      show: user?.role === "admin",
    },
    {
      href: "/logs",
      label: "Logs",
      icon: Logs,
      exact: false,
      show: user?.role === "admin" || user?.role === "audit",
    },
    {
      href: "/settings",
      label: "Settings",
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
          className="fixed inset-0 bg-slate-900/50 dark:bg-slate-950/75 backdrop-blur-xs z-30 lg:hidden transition-opacity"
          onClick={closeSidebar}
          aria-label="Close sidebar"
        />
      )}

      <aside
        id="sidebar"
        className={`fixed inset-y-0 left-0 z-40 lg:static lg:z-30 w-64 max-w-[85vw] bg-white dark:bg-slate-900 border-r border-slate-100 dark:border-slate-800 flex flex-col shrink-0 h-dvh lg:sticky lg:top-0 transition-transform duration-300 ease-in-out ${isOpen
          ? "translate-x-0 shadow-2xl"
          : "-translate-x-full lg:translate-x-0"
          }`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 sm:px-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-blue-700 flex items-center justify-center text-white shadow-sm shadow-blue-500/25 shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-none">
                Automate Evolved
              </h1>
            </div>
          </div>

          {/* Close button for mobile drawer */}
          <button
            type="button"
            onClick={closeSidebar}
            className="w-10 h-10 rounded-xl text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition lg:hidden cursor-pointer"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Sections */}
        <div className="flex-1 px-4 py-4 space-y-6 overflow-y-auto">
          {/* MAIN Group */}
          <div>
            <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-3 mb-2">
              Main
            </p>
            <nav className="space-y-1">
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
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition min-h-[44px] ${isActive
                        ? "bg-blue-50/80 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shadow-2xs"
                        : "text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200"
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
            </nav>
          </div>
        </div>
      </aside>
    </>
  );
};

