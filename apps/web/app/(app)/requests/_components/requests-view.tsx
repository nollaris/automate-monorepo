"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { requestService } from "@/lib/api";
import type { RequestRecord } from "@/types";
import { RequestsTable } from "./requests-table";
import { RequestDetailView } from "../[ref_no]/_components/request-detail-view";
import { UploadModal } from "@/components/upload-modal";
import { SyncModal } from "@/app/(app)/sync/_components/sync-modal";
import { Alert } from "@/components/ui/Alert";
import { Clock, CheckCircle2, Terminal } from "lucide-react";

export function RequestsView() {
  const { user } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<RequestRecord[]>([]);
  const [_loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [search, setSearch] = useState("");
  const [selectedRecord, setSelectedRecord] = useState<RequestRecord | null>(
    null,
  );
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isSyncOpen, setIsSyncOpen] = useState(false);

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const loadData = useCallback(async (targetPage = 1, searchQuery = "") => {
    try {
      setLoading(true);
      const res = await requestService.getData({
        page: targetPage,
        limit: 20,
        q: searchQuery,
      });
      const fetchedRecords = res.records || [];
      setRecords(fetchedRecords);

      // Auto-select first item if none selected or current selection not in new list
      setSelectedRecord((prev) => {
        if (prev) {
          const match = fetchedRecords.find(
            (r) => r["Ref No"] === prev["Ref No"],
          );
          if (match) return match;
        }
        return fetchedRecords[0] || null;
      });

      if (res.meta) {
        setTotalPages(res.meta.total_pages || 1);
        setTotalRecords(res.meta.total || 0);
        setPage(res.meta.page || 1);
      } else {
        const total = res.total || fetchedRecords.length;
        setTotalRecords(total);
        setTotalPages(Math.max(1, Math.ceil(total / 20)));
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to fetch access records",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(1, "");
  }, [loadData]);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    loadData(newPage, search);
  };

  const handleSearchChange = (newSearch: string) => {
    setSearch(newSearch);
    loadData(1, newSearch);
  };

  const handleToggleStatus = async (ref_no: string) => {
    try {
      const res = await requestService.toggleStatus(ref_no);
      setNotification({ type: "success", message: res.message });
      const nextStatus = res.status as "pending" | "completed";
      setRecords((prev) =>
        prev.map((r) => {
          if (r["Ref No"] === ref_no) {
            return { ...r, status: nextStatus };
          }
          return r;
        }),
      );
      if (selectedRecord && selectedRecord["Ref No"] === ref_no) {
        setSelectedRecord((prev) =>
          prev ? { ...prev, status: nextStatus } : null,
        );
      }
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
      loadData(page, search);
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to delete record",
      });
    }
  };

  const handleSelectRecord = (record: RequestRecord) => {
    setSelectedRecord(record);
  };

  const handleOpenView = (record: RequestRecord) => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      // On mobile screens, navigate to the dedicated detail view
      if (record["Ref No"]) {
        router.push(`/requests/${encodeURIComponent(record["Ref No"])}`);
      }
    } else {
      setSelectedRecord(record);
    }
  };

  // Quick tally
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
            Active Directory & Exchange mailbox requests queue and PowerShell
            generator
          </p>
        </div>

        {/* Status Count Pills */}
        <div className="flex items-center gap-2 text-xs font-mono">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] border border-[#d98a00]/30">
            <Clock className="w-3.5 h-3.5" />
            <span className="font-sans font-medium">Pending:</span>
            <span className="font-bold">{pageStats.pendingOnPage}</span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f] border border-[#1f8f5f]/30">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span className="font-sans font-medium">Provisioned:</span>
            <span className="font-bold">{pageStats.completedOnPage}</span>
          </div>
        </div>
      </div>

      {/* Notification Toast/Banner */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Two-Pane Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Pane: Requests Queue (5 cols on lg, 4 cols on xl) */}
        <div className="lg:col-span-5 xl:col-span-5 w-full">
          <RequestsTable
            records={records}
            selectedRefNo={selectedRecord?.["Ref No"]}
            onSelectRecord={handleSelectRecord}
            onToggleStatus={handleToggleStatus}
            onDeleteRecord={handleDeleteRecord}
            onOpenUpload={() => setIsUploadOpen(true)}
            onOpenSync={() => setIsSyncOpen(true)}
            onOpenView={handleOpenView}
            onRowClick={handleOpenView}
            canEdit={canEdit}
            isAdmin={isAdmin}
            exportUrl={requestService.getExportUrl()}
            page={page}
            totalPages={totalPages}
            totalRecords={totalRecords}
            onPageChange={handlePageChange}
            onSearchChange={handleSearchChange}
            searchValue={search}
            compact={true}
          />
        </div>

        {/* Right Pane: Selected Request Provisioning Desk (7 cols on lg, 7 cols on xl) */}
        <div className="hidden lg:block lg:col-span-7 xl:col-span-7 w-full sticky top-18">
          {selectedRecord ? (
            <RequestDetailView
              refNoOverride={selectedRecord["Ref No"]}
              initialRecord={selectedRecord}
              onStatusUpdated={(refNo, nextStatus) => {
                setRecords((prev) =>
                  prev.map((r) =>
                    r["Ref No"] === refNo ? { ...r, status: nextStatus } : r,
                  ),
                );
              }}
              isInline={true}
            />
          ) : (
            <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-12 text-center text-[#667085]">
              <div className="w-10 h-10 rounded-md bg-[#eeeee9] dark:bg-[#202735] flex items-center justify-center mx-auto mb-3 text-[#2f5bea]">
                <Terminal className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                No request selected
              </h3>
              <p className="text-xs text-[#667085] mt-1 max-w-xs mx-auto">
                Select an item from the queue on the left to configure username,
                generate credentials, and copy PowerShell provisioning scripts.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Sync from Paolo Portal Modal */}
      <SyncModal
        isOpen={isSyncOpen}
        onClose={() => setIsSyncOpen(false)}
        onSuccess={(msg) => {
          setNotification({ type: "success", message: msg });
          loadData(1, search);
        }}
      />

      {/* Upload PDF Modal */}
      <UploadModal
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={(msg) => {
          setNotification({ type: "success", message: msg });
          loadData(1, search);
        }}
      />
    </div>
  );
}
