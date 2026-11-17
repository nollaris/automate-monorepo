"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { requestService } from "@/lib/api";
import type { RequestRecord, KpiStats } from "@/types";
import { KpiCards } from "./kpi-cards";
import { RecentRequestsTable } from "./recent-requests-table";
import { Alert } from "@/components/ui/Alert";

export function Dashboard() {
  const [allRecords, setAllRecords] = useState<RequestRecord[]>([]);
  const [_loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const firstPage = await requestService.getData({ page: 1, limit: 200 });
      let combinedRecords = firstPage.records || [];
      const totalPages = firstPage.meta?.total_pages ?? 1;

      if (totalPages > 1) {
        const pagePromises = [];
        for (let p = 2; p <= totalPages; p++) {
          pagePromises.push(requestService.getData({ page: p, limit: 200 }));
        }
        const restPages = await Promise.all(pagePromises);
        for (const pageRes of restPages) {
          if (pageRes.records?.length) {
            combinedRecords = combinedRecords.concat(pageRes.records);
          }
        }
      }

      setAllRecords(combinedRecords);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to fetch queue data.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Compute KPI statistics
  const stats: KpiStats = useMemo(() => {
    let completed = 0;
    let pending = 0;

    for (const r of allRecords) {
      if (r.status === "completed") completed++;
      else pending++;
    }

    return {
      total: allRecords.length,
      completed,
      pending,
    };
  }, [allRecords]);

  // Extract recent 10 records, prioritizing pending first then timestamp
  const recentRecords = useMemo(() => {
    const sorted = [...allRecords].sort((a, b) => {
      // Pending first
      if (a.status !== b.status) {
        return a.status === "pending" ? -1 : 1;
      }
      const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (dateB !== dateA) return dateB - dateA;
      return (b.id || 0) - (a.id || 0);
    });
    return sorted.slice(0, 10);
  }, [allRecords]);

  return (
    <div className="space-y-4 w-full">
      {/* Page Header */}
      <div>
        <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
          Dashboard Overview
        </h1>
        <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
          Directory and mailbox provisioning queue status
        </p>
      </div>

      {/* Alert Notification */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Quiet Metric Summary Strip */}
      <KpiCards stats={stats} />

      {/* Priority Provisioning Queue */}
      <RecentRequestsTable records={recentRecords} />
    </div>
  );
}
