import { Suspense } from "react";
import type { Metadata } from "next";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { getRoleLabel } from "@/lib/display-labels";
import { Badge } from "@repo/ui/components/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { ChangePasswordForm } from "@/components/change-password-form";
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
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-foreground">ตั้งค่าระบบ</h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {isAdmin
            ? "ข้อมูลบัญชีผู้ใช้งาน การเปลี่ยนรหัสผ่าน และการบำรุงรักษาระบบ"
            : "จัดการข้อมูลบัญชีและความปลอดภัยของคุณ"}
        </p>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader className="border-b">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Users className="size-4 text-muted-foreground" />
              <span>ข้อมูลบัญชี</span>
            </CardTitle>
            <CardDescription className="text-xs">
              รายละเอียดบัญชีที่กำลังเข้าใช้งาน
            </CardDescription>
          </CardHeader>
          <CardContent className="grid divide-y p-0 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อผู้ใช้</span>
              <span className="font-mono font-medium text-foreground">
                {user?.username || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">ชื่อ-นามสกุล</span>
              <span className="block truncate font-medium text-foreground">
                {user?.full_name || "—"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3 sm:block sm:space-y-1">
              <span className="block text-muted-foreground">บทบาท</span>
              <Badge variant="secondary">
                {user?.role ? getRoleLabel(user.role) : "—"}
              </Badge>
            </div>
          </CardContent>
        </Card>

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
