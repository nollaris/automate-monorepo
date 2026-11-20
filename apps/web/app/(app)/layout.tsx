"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ForceChangePasswordModal } from "@/components/force-change-password-modal";
import { useAuth } from "@/context/auth-context";
import { Skeleton } from "@repo/ui/components/skeleton";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [user, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div
        aria-busy="true"
        aria-label="Verifying session"
        className="flex min-h-dvh w-full bg-background"
      >
        {/* Desktop sidebar skeleton (sidebar-07 expanded) */}
        <div className="hidden md:flex w-60 shrink-0 flex-col justify-between p-3 border-r border-border bg-sidebar">
          <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <div className="space-y-2 pt-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </div>
          <Skeleton className="h-10 w-full" />
        </div>
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top header bar skeleton */}
          <div className="h-14 border-b border-border bg-card px-4 flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-7 w-24" />
          </div>
          {/* Main workspace skeleton */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="bg-card rounded-md border border-border p-4 space-y-3">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-5/6" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mustChangePassword = Boolean(user.must_change_password);

  return (
    <>
      <SidebarProvider
        defaultOpen={true}
        className={
          mustChangePassword
            ? "bg-background pointer-events-none select-none"
            : "bg-background"
        }
        aria-hidden={mustChangePassword || undefined}
      >
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <SiteHeader />
          <div className="flex flex-1 min-w-0 w-full p-3 xs:p-4 sm:p-5">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
      <ForceChangePasswordModal isOpen={mustChangePassword} />
    </>
  );
}
