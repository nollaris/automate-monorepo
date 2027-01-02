import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { getRoleLabel } from "@/lib/display-labels";
import { Badge } from "@repo/ui/components/badge";
import { ChangePasswordForm } from "@/components/change-password-form";
import { PageHeader } from "@/components/page-header";
import { Users } from "lucide-react";
import { AdminSettingsSection } from "./_components/settings-content";
import { AdminSettingsSkeleton } from "./_components/settings-skeleton";
import { getServerSettingsOverview } from "./_lib/settings-server-service";

export const metadata: Metadata = {
  title: "ตั้งค่าระบบ",
};

async function AdminSettingsLoader() {
  const overview = await getServerSettingsOverview();

  return (
    <AdminSettingsSection
      initialStats={overview.stats ?? undefined}
      initialRetention={overview.retention ?? undefined}
    />
  );
}

export default async function SettingsPage() {
  const user = await getServerCurrentUser();
  const isAdmin = user?.role === "admin";

  return (
    <div className="w-full space-y-5">
      <PageHeader
        title="ตั้งค่าระบบ"
        description={
          isAdmin
            ? "ข้อมูลบัญชีผู้ใช้งาน การเปลี่ยนรหัสผ่าน และการบำรุงรักษาระบบ"
            : "จัดการข้อมูลบัญชีและความปลอดภัยของคุณ"
        }
      />

      <div className="space-y-4">
        <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
          <div className="space-y-0.5 border-b border-border px-6 py-4">
            <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
              <Users className="size-4 text-muted-foreground" />
              <span>ข้อมูลบัญชี</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              รายละเอียดบัญชีที่กำลังเข้าใช้งาน
            </p>
          </div>
          <div className="grid divide-y divide-border text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between gap-3 px-6 py-3.5 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อผู้ใช้</span>
              <span className="font-mono font-medium text-foreground">
                {user?.username || "-"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-6 py-3.5 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อ-นามสกุล</span>
              <span className="block truncate font-medium text-foreground">
                {user?.full_name || "-"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-6 py-3.5 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">บทบาท</span>
              <Badge variant="secondary">
                {user?.role ? getRoleLabel(user.role) : "-"}
              </Badge>
            </div>
          </div>
        </section>

        <ChangePasswordForm variant="section" />

        {isAdmin && (
          <Suspense fallback={<AdminSettingsSkeleton />}>
            <AdminSettingsLoader />
          </Suspense>
        )}
      </div>
    </div>
  );
}
