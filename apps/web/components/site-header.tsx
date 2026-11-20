"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SidebarTrigger } from "@repo/ui/components/sidebar";
import { Separator } from "@repo/ui/components/separator";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/breadcrumb";
import { ThemeToggle } from "./theme-toggle";
import { NotificationBell } from "./notification-bell";

export function SiteHeader() {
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
    <header className="bg-card border-b border-border h-14 px-3 sm:px-6 flex items-center justify-between sticky top-0 z-20 transition-colors">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <SidebarTrigger className="border border-border bg-background md:bg-transparent" />
        <Separator orientation="vertical" className="h-4 hidden xs:block" />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem className="hidden sm:inline-flex">
              <Link
                href="/"
                className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-sm"
              >
                AccessOps
              </Link>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="hidden sm:inline-flex" />
            <BreadcrumbItem>
              <BreadcrumbPage className="truncate">
                {getSectionName()}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <NotificationBell />
        <ThemeToggle />
      </div>
    </header>
  );
}
