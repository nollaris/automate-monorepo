"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { SidebarInset, SidebarProvider } from "@repo/ui/components/sidebar";
import { Skeleton } from "@repo/ui/components/skeleton";
import { AppSidebar } from "./app-sidebar";
import { ForceChangePasswordModal } from "./force-change-password-modal";
import { SiteHeader } from "./site-header";
import { useAuth } from "@/app/_lib/auth-context";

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
    return (
      <div
        aria-busy="true"
        aria-label="Verifying session"
        className="flex min-h-dvh w-full bg-background"
      >
        <div
          className={`hidden md:flex shrink-0 flex-col justify-between p-2 border-r border-border bg-sidebar ${
            sidebarOpen ? "w-64" : "w-12"
          }`}
        >
          <div className="space-y-4">
            <Skeleton className="h-12 w-full rounded-lg" />
            <div className="space-y-2 pt-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </div>
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-16 px-4 flex items-center justify-between">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-7 w-24" />
          </div>
          <div className="flex flex-1 flex-col gap-4 p-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-full max-w-64" />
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
          <SiteHeader />
          <div className="flex flex-1 flex-col gap-4 p-4 min-w-0">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
      <ForceChangePasswordModal isOpen={mustChangePassword} />
    </>
  );
}
