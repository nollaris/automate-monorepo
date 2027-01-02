import React from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AuthProvider } from "@/providers/auth-provider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, cookieStore] = await Promise.all([
    getServerCurrentUser(),
    cookies(),
  ]);

  if (!user) {
    redirect("/login");
  }

  const sidebarCookie = cookieStore.get("sidebar_state")?.value;
  const initialSidebarOpen = sidebarCookie !== "false";

  return (
    <AuthProvider initialUser={user}>
      <AppShell initialSidebarOpen={initialSidebarOpen}>{children}</AppShell>
    </AuthProvider>
  );
}
