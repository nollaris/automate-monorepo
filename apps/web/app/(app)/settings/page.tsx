import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import SettingsContent from "./_components/settings-content";
import { SettingsSkeleton } from "./_components/settings-skeleton";
import { getServerSettingsOverview } from "./_lib/settings-server-service";

export const metadata: Metadata = {
  title: "ตั้งค่าระบบ",
};

async function SettingsLoader() {
  const user = await getServerCurrentUser();
  const isAdmin = user?.role === "admin";
  const overview = isAdmin ? await getServerSettingsOverview() : null;

  return (
    <SettingsContent
      initialStats={overview?.stats ?? undefined}
      initialRetention={overview?.retention ?? undefined}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsLoader />
    </Suspense>
  );
}
