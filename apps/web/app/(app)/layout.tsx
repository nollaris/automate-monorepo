"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SidebarProvider } from "@/context/SidebarContext";
import { Sidebar } from "@/components/Sidebar";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/context/AuthContext";
import { Loader2 } from "lucide-react";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        const fromParam =
          pathname && pathname !== "/"
            ? `?from=${encodeURIComponent(pathname)}`
            : "";
        router.replace(`/login${fromParam}`);
      } else if (user.must_change_password && pathname !== "/change-password") {
        router.push("/change-password");
      }
    }
  }, [user, isLoading, pathname, router]);

  if (isLoading || !user) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-[#f6f6f3] dark:bg-[#11151c]">
        <div className="text-center text-[#667085]">
          <Loader2 className="w-6 h-6 text-[#2f5bea] animate-spin mx-auto mb-2" />
          <p className="text-xs font-medium">Verifying session...</p>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-[#f6f6f3] dark:bg-[#11151c]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <SiteHeader />
          <main className="flex flex-1 w-full p-4 sm:p-5">{children}</main>
        </div>
      </div>
    </SidebarProvider>
  );
}
