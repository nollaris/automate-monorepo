"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { RequestRecord } from "@/types";
import { RequestsTable } from "./requests-table";
import { UploadModal } from "@/components/upload-modal";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Clock, CheckCircle2, RefreshCw } from "lucide-react";

export function RequestsView() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");
  const debouncedSearch = useDebouncedValue(search, 300);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      q: debouncedSearch,
      status: statusFilter,
    }),
    [page, debouncedSearch, statusFilter],
  );

  const { data, isFetching, isError, error, dataUpdatedAt, refetch } = useQuery(
    {
      queryKey: requestKeys.list(queryParams),
      queryFn: ({ signal }) =>
        requestService.getData({
          ...queryParams,
          signal,
        }),
      placeholderData: keepPreviousData,
      staleTime: 20_000,
      refetchOnWindowFocus: true,
      refetchInterval: 45_000,
      refetchIntervalInBackground: false,
    },
  );

  const records = useMemo(() => data?.records ?? [], [data]);
  const totalPages = data?.meta?.total_pages || Math.max(1, Math.ceil((data?.total || records.length) / 20));
  const totalRecords = data?.meta?.total ?? data?.total ?? records.length;

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSearchChange = (newSearch: string) => {
    setSearch(newSearch);
    setPage(1);
  };

  const handleStatusFilterChange = (
    nextStatus: "all" | "pending" | "completed",
  ) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleToggleStatus = async (ref_no: string) => {
    try {
      const res = await requestService.toggleStatus(ref_no);
      setNotification({ type: "success", message: res.message });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
      ]);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to update status",
      });
    }
  };

  const handleDeleteRecord = async (ref_no: string) => {
    if (!window.confirm(`Permanently remove request Ref: ${ref_no}?`)) return;
    try {
      const res = await requestService.deleteRecord(ref_no);
      setNotification({
        type: "success",
        message: res.message || "Request record removed successfully",
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
      ]);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to delete record",
      });
    }
  };

  const handleRowClick = (record: RequestRecord) => {
    if (record["Ref No"]) {
      router.push(`/requests/${encodeURIComponent(record["Ref No"])}/view`);
    }
  };

  // Quick tally for items currently visible on this page
  const pageStats = useMemo(() => {
    const pendingOnPage = records.filter(
      (r) => r.status !== "completed",
    ).length;
    const completedOnPage = records.filter(
      (r) => r.status === "completed",
    ).length;
    return { pendingOnPage, completedOnPage };
  }, [records]);

  return (
    <div className="space-y-4 w-full">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#e2e2dc] dark:border-[#283244]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
              Provisioning Desk
            </h1>
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#eeeee9] dark:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] font-medium border border-[#e2e2dc] dark:border-[#283244]">
              {totalRecords} total
            </span>
          </div>
          <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Active Directory & Exchange mailbox requests queue and provisioning
            workbench
          </p>
        </div>

        {/* Status Count Indicators & Refresh */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {dataUpdatedAt > 0 && (
            <span className="text-[11px] text-[#667085] dark:text-[#94a3b8]">
              Updated {new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}
            </span>
          )}
          <Button
            variant="outline"
            size="xs"
            onClick={() => refetch()}
            disabled={isFetching}
            title="Refresh requests"
          >
            <RefreshCw
              className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] border border-[#d98a00]/30">
            <Clock className="w-3.5 h-3.5" />
            <span className="font-sans font-medium">Pending:</span>
            <span className="font-bold">{pageStats.pendingOnPage}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f] border border-[#1f8f5f]/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="font-sans font-medium">Provisioned:</span>
            <span className="font-bold">{pageStats.completedOnPage}</span>
          </div>
        </div>
      </div>

      {/* Query Error Banner */}
      {isError && (
        <Alert
          type="error"
          message={
            error instanceof Error
              ? error.message
              : "Failed to fetch access records"
          }
        />
      )}

      {/* Notification Toast/Banner */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Full-Width Requests Table */}
      <div className="w-full">
        <RequestsTable
          records={records}
          onToggleStatus={handleToggleStatus}
          onDeleteRecord={handleDeleteRecord}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenSync={() => router.push("/sync")}
          onOpenView={handleRowClick}
          onRowClick={handleRowClick}
          canEdit={canEdit}
          isAdmin={isAdmin}
          exportUrl={requestService.getExportUrl()}
          page={page}
          totalPages={totalPages}
          totalRecords={totalRecords}
          onPageChange={handlePageChange}
          onSearchChange={handleSearchChange}
          searchValue={search}
          statusFilter={statusFilter}
          onStatusFilterChange={handleStatusFilterChange}
          compact={false}
        />
      </div>

      {/* Upload PDF Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={async (msg) => {
          setNotification({ type: "success", message: msg });
          setPage(1);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
            queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
          ]);
        }}
      />
    </div>
  );
}
