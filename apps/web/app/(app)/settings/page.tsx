import { Suspense } from "react";
import type { Metadata } from "next";
import SettingsContent from "@/features/settings/components/settings-content";
import { SettingsSkeleton } from "@/features/settings/components/settings-skeleton";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
