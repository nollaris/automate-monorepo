import { Suspense } from "react";
import type { Metadata } from "next";
import SettingsContent from "./_components/settings-content";
import { SettingsSkeleton } from "./_components/settings-skeleton";

export const metadata: Metadata = {
  title: "ตั้งค่าระบบ",
};

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
