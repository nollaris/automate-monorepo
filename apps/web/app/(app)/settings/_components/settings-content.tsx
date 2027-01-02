"use client";

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import {
  settingsService,
  type DatabaseStats,
  type LogRetentionSettings,
} from "@/lib/api/settings";
import { settingsKeys } from "@/lib/query-keys";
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
import { StatusToast } from "@/components/status-toast";
import { DangerZoneCard } from "./danger-zone-card";
import { LogRetentionCard } from "./log-retention-card";
import { Users } from "lucide-react";

interface SettingsContentProps {
  initialStats?: DatabaseStats;
  initialRetention?: LogRetentionSettings;
}

export default function SettingsPage({
  initialStats,
  initialRetention,
}: SettingsContentProps = {}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const statsQuery = useQuery({
    queryKey: settingsKeys.dbStats(),
    queryFn: () => settingsService.getDbStats(),
    initialData: initialStats,
    enabled: isAdmin,
  });

  const stats = statsQuery.data ?? null;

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

      {isAdmin && actionError && (
        <StatusToast
          tone="error"
          message={actionError}
          onClose={() => setActionError("")}
        />
      )}

      {isAdmin && actionSuccess && (
        <StatusToast
          tone="success"
          message={actionSuccess}
          onClose={() => setActionSuccess("")}
        />
      )}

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
          <LogRetentionCard
            stats={stats}
            initialRetention={initialRetention}
            onSuccess={(msg) => setActionSuccess(msg)}
            onError={(msg) => setActionError(msg)}
          />
        )}

        {isAdmin && (
          <DangerZoneCard
            stats={stats}
            onSuccess={(msg) => setActionSuccess(msg)}
            onError={(msg) => setActionError(msg)}
          />
        )}
      </div>
    </div>
  );
}
