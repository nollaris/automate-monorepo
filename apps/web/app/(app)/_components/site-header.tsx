"use client";

import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
} from "@repo/ui/components/breadcrumb";
import { Separator } from "@repo/ui/components/separator";
import { SidebarTrigger } from "@repo/ui/components/sidebar";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  const pathname = usePathname();

  const getSectionName = () => {
    if (pathname === "/") return "Dashboard Overview";
    if (pathname.startsWith("/requests")) return "Requests Queue";
    if (pathname.startsWith("/history")) return "Requests History";
    if (pathname.startsWith("/sync")) return "Portal Sync";
    if (pathname.startsWith("/users")) return "Users";
    if (pathname.startsWith("/hospital")) return "Hospitals";
    if (pathname.startsWith("/logs")) return "Audit Logs";
    if (pathname.startsWith("/settings")) return "Settings";
    return "Desk";
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b bg-background/80 backdrop-blur-md supports-backdrop-filter:bg-background/60 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
      <div className="flex items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mr-2 data-vertical:h-4 data-vertical:self-center"
        />
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbPage>{getSectionName()}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>
      <div className="flex items-center gap-2 px-4 shrink-0">
        <ThemeToggle />
      </div>
    </header>
  );
}
