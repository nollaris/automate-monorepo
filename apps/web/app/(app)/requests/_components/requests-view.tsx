"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { RequestRecord } from "@/types";
import { RequestsTable, type ScopeFilterValue } from "./requests-table";
import { StatusConfirmModal } from "./status-confirm-modal";
import { UploadModal } from "@/components/upload-modal";
import { Alert } from "@/components/ui/Alert";
import { Clock, CheckCircle2 } from "lucide-react";

const VALID_SCOPES: ScopeFilterValue[] = [
  "all",
  "ad",
  "email",
  "internet",
  "webapp",
  "vpn",
];

const VALID_STATUSES = ["all", "pending", "completed"] as const;
const ASCII_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
const ASCII_PRINTABLE_PATTERN = /^[\x20-\x7E]+$/;

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(encoded: string): string | null {
  try {
    const padded =
      encoded.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function buildRequestsQueryString(options: {
  page: number;
  search: string;
  statusFilter: "all" | "pending" | "completed";
  scopeFilter: ScopeFilterValue;
  hospitalFilter: string;
}): string {
  const params = new URLSearchParams();
  if (options.page > 1) params.set("page", String(options.page));
  if (options.search) {
    if (ASCII_PRINTABLE_PATTERN.test(options.search)) {
      params.set("q", options.search);
    } else {
      params.set("qb", encodeBase64Url(options.search));
    }
  }
  if (options.statusFilter !== "pending") {
    params.set("status", options.statusFilter);
  }
  if (options.scopeFilter !== "all") {
    params.set("scope", options.scopeFilter);
  }
  if (
    options.hospitalFilter !== "all" &&
    ASCII_CODE_PATTERN.test(options.hospitalFilter)
  ) {
    params.set("hospital", options.hospitalFilter);
  }
  const qs = params.toString();
  return qs ? `/requests?${qs}` : "/requests";
}

export function RequestsView() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("pending");
  const [scopeFilter, setScopeFilter] = useState<ScopeFilterValue>("all");
  const [hospitalFilter, setHospitalFilter] = useState("all");
  const [pendingStatusRecord, setPendingStatusRecord] =
    useState<RequestRecord | null>(null);
  const hasInitializedUrlRef = useRef(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlPage = Number(params.get("page"));
    if (Number.isInteger(urlPage) && urlPage >= 1) {
      setPage(urlPage);
    }
    const urlQb = params.get("qb");
    const urlQ = params.get("q");
    if (urlQb) {
      const decoded = decodeBase64Url(urlQb);
      if (decoded !== null) setSearch(decoded);
    } else if (urlQ !== null) {
      setSearch(urlQ);
    }
    const urlStatus = params.get("status");
    if (
      urlStatus &&
      (VALID_STATUSES as readonly string[]).includes(urlStatus)
    ) {
      setStatusFilter(urlStatus as "all" | "pending" | "completed");
    }
    const urlScope = params.get("scope");
    if (urlScope && VALID_SCOPES.includes(urlScope as ScopeFilterValue)) {
      setScopeFilter(urlScope as ScopeFilterValue);
    }
    const urlHospital = params.get("hospital");
    if (urlHospital && ASCII_CODE_PATTERN.test(urlHospital)) {
      setHospitalFilter(urlHospital);
    }
    hasInitializedUrlRef.current = true;
  }, []);

  useEffect(() => {
    if (!hasInitializedUrlRef.current) return;
    const targetUrl = buildRequestsQueryString({
      page,
      search: debouncedSearch,
      statusFilter,
      scopeFilter,
      hospitalFilter,
    });
    router.replace(targetUrl, { scroll: false });
  }, [page, debouncedSearch, statusFilter, scopeFilter, hospitalFilter, router]);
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
      scope: scopeFilter,
      hospital: hospitalFilter,
    }),
    [page, debouncedSearch, statusFilter, scopeFilter, hospitalFilter],
  );

  const listQueryKey = useMemo(
    () => requestKeys.list(queryParams),
    [queryParams],
  );

  const { data, isError, error, dataUpdatedAt } = useQuery(
    {
      queryKey: listQueryKey,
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

  const { data: filterOptions } = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: ({ signal }) => requestService.getFilterOptions(signal),
    staleTime: 5 * 60_000,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (ref_no: string) => requestService.toggleStatus(ref_no),
    onMutate: async (ref_no) => {
      await queryClient.cancelQueries({ queryKey: requestKeys.lists() });
      const previousList = queryClient.getQueryData<{
        records: RequestRecord[];
        columns: string[];
        total: number;
        meta?: any;
      }>(listQueryKey);

      if (previousList) {
        queryClient.setQueryData(listQueryKey, {
          ...previousList,
          records: previousList.records.map((r) => {
            if (r["Ref No"] !== ref_no) return r;
            const nextStatus: "pending" | "completed" =
              r.status === "completed" ? "pending" : "completed";
            return {
              ...r,
              status: nextStatus,
              completed_by: nextStatus === "completed" ? (user?.id ?? null) : null,
              completed_by_username:
                nextStatus === "completed" ? (user?.username ?? null) : null,
              completed_at:
                nextStatus === "completed" ? new Date().toISOString() : null,
            };
          }),
        });
      }

      return { previousList };
    },
    onError: (err: Error, _ref_no, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(listQueryKey, context.previousList);
      }
      setNotification({
        type: "error",
        message: err.message || "Failed to update status",
      });
    },
    onSuccess: (res, ref_no) => {
      setNotification({ type: "success", message: res.message });
      queryClient.invalidateQueries({ queryKey: requestKeys.detail(ref_no) });
      queryClient.invalidateQueries({
        queryKey: requestKeys.auditTrails(ref_no),
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
    },
  });

  const deleteRecordMutation = useMutation({
    mutationFn: (ref_no: string) => requestService.deleteRecord(ref_no),
    onSuccess: (res, ref_no) => {
      setNotification({
        type: "success",
        message: res.message || "Request record removed successfully",
      });
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
      queryClient.removeQueries({ queryKey: requestKeys.detail(ref_no) });
    },
    onError: (err: Error) => {
      setNotification({
        type: "error",
        message: err.message || "Failed to delete record",
      });
    },
  });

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

  const handleScopeFilterChange = (nextScope: ScopeFilterValue) => {
    setScopeFilter(nextScope);
    setPage(1);
  };

  const handleHospitalFilterChange = (nextHospital: string) => {
    setHospitalFilter(nextHospital);
    setPage(1);
  };

  const handleToggleStatus = (ref_no: string) => {
    toggleStatusMutation.mutate(ref_no, {
      onSettled: () => {
        setPendingStatusRecord(null);
      },
    });
  };

  const handleDeleteRecord = (ref_no: string) => {
    if (!window.confirm(`Permanently remove request Ref: ${ref_no}?`)) return;
    deleteRecordMutation.mutate(ref_no);
  };

  const currentRequestsUrl = useMemo(
    () =>
      buildRequestsQueryString({
        page,
        search,
        statusFilter,
        scopeFilter,
        hospitalFilter,
      }),
    [page, search, statusFilter, scopeFilter, hospitalFilter],
  );

  const getViewHref = useCallback(
    (refNo: string) =>
      `/requests/${encodeURIComponent(refNo)}/view?returnTo=${encodeURIComponent(currentRequestsUrl)}`,
    [currentRequestsUrl],
  );

  const handleRowClick = (record: RequestRecord) => {
    if (record["Ref No"]) {
      router.push(getViewHref(record["Ref No"]));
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
          <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
            Provisioning Desk
          </h1>
          <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Active Directory & Exchange mailbox requests queue and provisioning
            workbench
          </p>
        </div>

        {/* Status Count Indicators */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          {dataUpdatedAt > 0 && (
            <span className="text-[11px] text-[#667085] dark:text-[#94a3b8]">
              Updated {new Date(dataUpdatedAt).toLocaleTimeString("en-GB")}
            </span>
          )}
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
          onRequestStatusChange={(record) => setPendingStatusRecord(record)}
          onDeleteRecord={handleDeleteRecord}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenView={handleRowClick}
          onRowClick={handleRowClick}
          getViewHref={getViewHref}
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
          scopeFilter={scopeFilter}
          onScopeFilterChange={handleScopeFilterChange}
          hospitalFilter={hospitalFilter}
          onHospitalFilterChange={handleHospitalFilterChange}
          hospitalOptions={filterOptions?.hospitals}
          scopeOptions={filterOptions?.scopes}
          compact={false}
        />
      </div>

      {/* Status Confirmation Modal */}
      <StatusConfirmModal
        record={pendingStatusRecord}
        isOpen={pendingStatusRecord !== null}
        isLoading={toggleStatusMutation.isPending}
        onClose={() => setPendingStatusRecord(null)}
        onConfirm={handleToggleStatus}
      />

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
