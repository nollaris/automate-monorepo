"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/sidebar";
import { AppShellSkeleton } from "./app-shell-skeleton";
import { AppSidebar } from "./app-sidebar";
import { ForceChangePasswordModal } from "@/components/force-change-password-modal";
import { SiteHeader } from "./site-header";
import { BreadcrumbProvider } from "@/providers/breadcrumb-provider";
import { useAuth } from "@/providers/auth-provider";

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const match = document.cookie
      .split("; ")
      .find((row) => row.startsWith("sidebar_state="));
    if (match) {
      setSidebarOpen(match.split("=")[1] !== "false");
    }
  }, []);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return <AppShellSkeleton sidebarOpen={sidebarOpen} />;
  }

  const mustChangePassword = Boolean(user.must_change_password);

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
            <div className="flex flex-1 flex-col gap-4 p-4 min-w-0">
              {children}
            </div>
          </BreadcrumbProvider>
        </SidebarInset>
      </SidebarProvider>
      <ForceChangePasswordModal isOpen={mustChangePassword} />
    </>
  );
}
