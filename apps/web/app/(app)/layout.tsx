"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SidebarProvider } from "@/context/sidebar-context";
import { AppSidebar } from "@/components/app-sidebar";
import { SiteHeader } from "@/components/site-header";
import { ForceChangePasswordModal } from "@/components/force-change-password-modal";
import { useAuth } from "@/context/auth-context";
import { Skeleton } from "@/components/ui/skeleton";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      const fromParam =
        pathname && pathname !== "/"
          ? `?from=${encodeURIComponent(pathname)}`
          : "";
      router.replace(`/login${fromParam}`);
    }
  }, [user, isLoading, pathname, router]);

  if (isLoading || !user) {
    return (
      <div
        aria-busy="true"
        aria-label="Verifying session"
        className="flex min-h-screen w-full bg-[#f6f6f3] dark:bg-[#11151c]"
      >
        {/* Desktop 72px rail skeleton */}
        <div className="hidden md:flex w-[72px] shrink-0 flex-col items-center py-4 gap-4 border-r border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28]">
          <Skeleton className="w-8 h-8" />
          <div className="space-y-3 pt-4">
            <Skeleton className="w-9 h-9" />
            <Skeleton className="w-9 h-9" />
            <Skeleton className="w-9 h-9" />
            <Skeleton className="w-9 h-9" />
          </div>
        </div>
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top header bar skeleton */}
          <div className="h-12 border-b border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] px-4 flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-6 w-24" />
          </div>
          {/* Main workspace skeleton */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 space-y-3">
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
    <SidebarProvider>
      <div
        className={`flex min-h-screen w-full bg-[#f6f6f3] dark:bg-[#11151c]${
          mustChangePassword ? " pointer-events-none select-none" : ""
        }`}
        aria-hidden={mustChangePassword || undefined}
      >
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <SiteHeader />
          <main className="flex flex-1 w-full p-4 sm:p-5">{children}</main>
        </div>
      </div>
      <ForceChangePasswordModal isOpen={mustChangePassword} />
    </SidebarProvider>
  );
}
