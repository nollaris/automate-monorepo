"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { requestService } from "@/lib/api";
import type { RequestRecord } from "@/types";
import { RequestsTable } from "./requests-table";
import { UploadModal } from "@/components/upload-modal";
import { SyncModal } from "@/app/(app)/sync/_components/sync-modal";
import { Alert } from "@/components/ui/alert";

export function RequestsView() {
    const { user } = useAuth();
    const router = useRouter();
    const [records, setRecords] = useState<RequestRecord[]>([]);
    const [_loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);
    const [search, setSearch] = useState("");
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
                q: searchQuery
            });
            setRecords(res.records || []);
            if (res.meta) {
                setTotalPages(res.meta.total_pages || 1);
                setTotalRecords(res.meta.total || 0);
                setPage(res.meta.page || 1);
            } else {
                const total = res.total || (res.records ? res.records.length : 0);
                setTotalRecords(total);
                setTotalPages(Math.max(1, Math.ceil(total / 20)));
            }
        } catch (err: any) {
            setNotification({
                type: "error",
                message: err.message || "Failed to fetch data",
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
            setRecords((prev) =>
                prev.map((r) => {
                    if (r["Ref No"] === ref_no) {
                        return { ...r, status: res.status as "pending" | "completed" };
                    }
                    return r;
                }),
            );
        } catch (err: any) {
            setNotification({
                type: "error",
                message: err.message || "Failed to update status",
            });
        }
    };

    const handleDeleteRecord = async (ref_no: string) => {
        if (!window.confirm(`Are you sure you want to delete request Ref No: ${ref_no}?`))
            return;
        try {
            const res = await requestService.deleteRecord(ref_no);
            setNotification({ type: "success", message: res.message || "Record deleted successfully" });
            loadData(page, search);
        } catch (err: any) {
            setNotification({
                type: "error",
                message: err.message || "Failed to delete record",
            });
        }
    };

    const handleOpenView = (record: RequestRecord) => {
        if (record["Ref No"]) {
            router.push(`/requests/${encodeURIComponent(record["Ref No"])}`);
        }
    };

    return (
        <div className="space-y-6 w-full">
            {/* Page Title Section */}
            <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    Access Requests
                </h1>
                <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
                    Manage all access requests: search, filter status, toggle provisioning, import PDFs, and export CSV.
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

            {/* Main Requests Table / Cards */}
            <RequestsTable
                records={records}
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
            />

            {/* Sync from Portal Modal */}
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

