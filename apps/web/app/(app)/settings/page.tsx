import type { Metadata } from "next";
import { SettingsContent } from "@/features/settings";

export const metadata: Metadata = {
  title: "Settings",
};

export default function SettingsPage() {
  return <SettingsContent />;
}
