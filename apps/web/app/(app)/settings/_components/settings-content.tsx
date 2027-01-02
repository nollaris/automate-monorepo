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
import { StatusToast } from "@/components/status-toast";
import { DangerZoneCard } from "./danger-zone-card";
import { LogRetentionCard } from "./log-retention-card";

interface AdminSettingsSectionProps {
  initialStats?: DatabaseStats;
  initialRetention?: LogRetentionSettings;
}

export function AdminSettingsSection({
  initialStats,
  initialRetention,
}: AdminSettingsSectionProps = {}) {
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

  if (!isAdmin) {
    return null;
  }

  return (
    <>
      {actionError && (
        <StatusToast
          tone="error"
          message={actionError}
          onClose={() => setActionError("")}
        />
      )}

      {actionSuccess && (
        <StatusToast
          tone="success"
          message={actionSuccess}
          onClose={() => setActionSuccess("")}
        />
      )}

      <LogRetentionCard
        stats={stats}
        initialRetention={initialRetention}
        onSuccess={(msg) => setActionSuccess(msg)}
        onError={(msg) => setActionError(msg)}
      />

      <DangerZoneCard
        stats={stats}
        onSuccess={(msg) => setActionSuccess(msg)}
        onError={(msg) => setActionError(msg)}
      />
    </>
  );
}

export default AdminSettingsSection;
