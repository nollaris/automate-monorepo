"use client";

import React, { useState } from "react";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/sidebar";
import { AppSidebar } from "./app-sidebar";
import { ForceChangePasswordModal } from "@/components/force-change-password-modal";
import { SiteHeader } from "./site-header";
import { BreadcrumbProvider } from "@/providers/breadcrumb-provider";
import { useAuth } from "@/providers/auth-provider";

interface AppShellProps {
  children: React.ReactNode;
  initialSidebarOpen?: boolean;
}

export function AppShell({
  children,
  initialSidebarOpen = true,
}: AppShellProps) {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(initialSidebarOpen);

  const mustChangePassword = Boolean(user?.must_change_password);

  return (
    <>
      <SidebarProvider
        open={sidebarOpen}
        onOpenChange={setSidebarOpen}
        className={
          mustChangePassword
            ? "bg-background pointer-events-none select-none"
            : "bg-background"
        }
        aria-hidden={mustChangePassword || undefined}
      >
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <BreadcrumbProvider>
            <SiteHeader />
            <div className="flex flex-1 flex-col gap-5 p-4 md:px-6 md:py-5 lg:px-8 min-w-0">
              {children}
            </div>
          </BreadcrumbProvider>
        </SidebarInset>
      </SidebarProvider>
      <ForceChangePasswordModal isOpen={mustChangePassword} />
    </>
  );
}
