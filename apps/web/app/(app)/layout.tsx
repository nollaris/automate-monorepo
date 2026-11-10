"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { SidebarProvider } from "@/context/SidebarContext";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";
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
          pathname && pathname !== "/" ? `?from=${encodeURIComponent(pathname)}` : "";
        router.replace(`/login${fromParam}`);
      } else if (user.must_change_password && pathname !== "/change-password") {
        router.push("/change-password");
      }
    }
  }, [user, isLoading, pathname, router]);

  if (isLoading || !user) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-slate-950">
        <div className="text-center text-slate-400">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
          <p className="text-xs font-semibold">Verifying authentication...</p>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-[#f8fafc] dark:bg-[#0b0f19]">
        <Sidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <Header />
          <main className="flex flex-1 w-full p-4">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
