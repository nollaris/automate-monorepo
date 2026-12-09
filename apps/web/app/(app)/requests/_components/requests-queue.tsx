"use client";

import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { RequestRecord } from "@/types";
import { RequestsTable, type RequestSortOption } from "./requests-table";
import { StatusConfirmModal } from "@/components/status-confirm-modal";
import { UploadModal } from "./upload-modal";
import { StatusToast } from "@/components/status-toast";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { FileSpreadsheet, Upload, UserCheck } from "lucide-react";

const VALID_STATUSES = ["all", "pending", "completed"] as const;
const VALID_SCOPES = [
  "all",
  "ad",
  "email",
  "internet",
  "webapp",
  "vpn",
] as const;
const VALID_SORTS = [
  "ref_no_asc",
  "ref_no_desc",
  "created_at_desc",
  "created_at_asc",
] as const;

export type RequestScopeFilter = (typeof VALID_SCOPES)[number];

const ASCII_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
const ASCII_PRINTABLE_PATTERN = /^[\x20-\x7E]+$/;

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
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

function parseSortOption(sortOption: RequestSortOption): {
  sortBy: string;
  order: "asc" | "desc";
} {
  switch (sortOption) {
    case "ref_no_desc":
      return { sortBy: "ref_no", order: "desc" };
    case "created_at_desc":
      return { sortBy: "created_at", order: "desc" };
    case "created_at_asc":
      return { sortBy: "created_at", order: "asc" };
    case "ref_no_asc":
    default:
      return { sortBy: "ref_no", order: "asc" };
  }
}

function buildRequestsQueryString(options: {
  page: number;
  search: string;
  statusFilter: "all" | "pending" | "completed";
  scopeFilter: RequestScopeFilter;
  hospitalFilter: string;
  assigneeFilter?: string;
  sortOption: RequestSortOption;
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
  if (options.statusFilter !== "all") {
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
  if (
    options.assigneeFilter &&
    options.assigneeFilter !== "all" &&
    ASCII_CODE_PATTERN.test(options.assigneeFilter)
  ) {
    params.set("assignee", options.assigneeFilter);
  }
  if (options.sortOption !== "ref_no_asc") {
    params.set("sort", options.sortOption);
  }
  const qs = params.toString();
  return qs ? `/requests?${qs}` : "/requests";
}

export default function RequestsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");
  const [scopeFilter, setScopeFilter] = useState<RequestScopeFilter>("all");
  const [hospitalFilter, setHospitalFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [sortOption, setSortOption] = useState<RequestSortOption>("ref_no_asc");
  const [pendingStatusRecord, setPendingStatusRecord] =
    useState<RequestRecord | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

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
    if (urlScope && (VALID_SCOPES as readonly string[]).includes(urlScope)) {
      setScopeFilter(urlScope as RequestScopeFilter);
    }
    const urlHospital = params.get("hospital");
    if (urlHospital && ASCII_CODE_PATTERN.test(urlHospital)) {
      setHospitalFilter(urlHospital);
    }
    const urlAssignee = params.get("assignee");
    if (urlAssignee && ASCII_CODE_PATTERN.test(urlAssignee)) {
      setAssigneeFilter(urlAssignee);
    }
    const urlSort = params.get("sort");
    if (urlSort && (VALID_SORTS as readonly string[]).includes(urlSort)) {
      setSortOption(urlSort as RequestSortOption);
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
      assigneeFilter,
      sortOption,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      window.history.replaceState(null, "", targetUrl);
    }
  }, [
    page,
    debouncedSearch,
    statusFilter,
    scopeFilter,
    hospitalFilter,
    assigneeFilter,
    sortOption,
  ]);

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [deletingRefNo, setDeletingRefNo] = useState<string | null>(null);

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";
  const isOperator = user?.role === "operator";

  const { sortBy, order } = useMemo(
    () => parseSortOption(sortOption),
    [sortOption],
  );

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      q: debouncedSearch,
      status: statusFilter,
      scope: scopeFilter,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
      sortBy,
      order,
    }),
    [
      page,
      debouncedSearch,
      statusFilter,
      scopeFilter,
      hospitalFilter,
      assigneeFilter,
      isOperator,
      sortBy,
      order,
    ],
  );

  const listQueryKey = useMemo(
    () => requestKeys.list(queryParams),
    [queryParams],
  );

  const { data, isLoading, isFetching, isPlaceholderData, isError, error } =
    useQuery({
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
    });

  const summaryParams = useMemo(
    () => ({
      q: debouncedSearch,
      status: statusFilter,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
    }),
    [debouncedSearch, statusFilter, hospitalFilter, isOperator, assigneeFilter],
  );

  const { data: summaryData } = useQuery({
    queryKey: requestKeys.summary(summaryParams),
    queryFn: ({ signal }) =>
      requestService.getSummary({
        ...summaryParams,
        signal,
      }),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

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
              completed_by:
                nextStatus === "completed" ? (user?.id ?? null) : null,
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
    onError: (_err: Error, _ref_no, context) => {
      if (context?.previousList) {
        queryClient.setQueryData(listQueryKey, context.previousList);
      }
    },
    onSuccess: (_res, ref_no) => {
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
    onSuccess: (_res, ref_no) => {
      setDeletingRefNo(null);
      setActionNotice(`Removed request ${ref_no}.`);
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
      queryClient.removeQueries({ queryKey: requestKeys.detail(ref_no) });
    },
  });

  const autoAssignMutation = useMutation({
    mutationFn: () => requestService.autoAssignUnassigned(),
    onSuccess: (res) => {
      setActionNotice(
        res.message ||
          `Assigned ${res.assigned_requests} unassigned request(s).`,
      );
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
    },
  });

  const records = useMemo(() => data?.records ?? [], [data]);
  const totalPages =
    data?.meta?.total_pages ||
    Math.max(1, Math.ceil((data?.total || records.length) / 20));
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

  const handleScopeFilterChange = (nextScope: RequestScopeFilter) => {
    setScopeFilter(nextScope);
    setPage(1);
  };

  const handleHospitalFilterChange = (nextHospital: string) => {
    setHospitalFilter(nextHospital);
    setPage(1);
  };

  const handleSortOptionChange = (nextSort: RequestSortOption) => {
    setSortOption(nextSort);
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch("");
    setScopeFilter("all");
    setHospitalFilter("all");
    setAssigneeFilter("all");
    setStatusFilter("all");
    setSortOption("ref_no_asc");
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
    setDeletingRefNo(ref_no);
  };

  const currentListUrl = useMemo(
    () =>
      buildRequestsQueryString({
        page,
        search: debouncedSearch,
        statusFilter,
        scopeFilter,
        hospitalFilter,
        assigneeFilter,
        sortOption,
      }),
    [
      page,
      debouncedSearch,
      statusFilter,
      scopeFilter,
      hospitalFilter,
      assigneeFilter,
      sortOption,
    ],
  );

  const getViewHref = useCallback(
    (identifier: string | number) => {
      const base = `/requests/${encodeURIComponent(String(identifier))}`;
      return currentListUrl !== "/requests"
        ? `${base}?returnTo=${encodeURIComponent(currentListUrl)}`
        : base;
    },
    [currentListUrl],
  );

  const handleRowClick = (record: RequestRecord) => {
    const targetKey = record.id ?? record["Ref No"];
    if (targetKey !== undefined && targetKey !== "") {
      router.push(getViewHref(targetKey));
    }
  };

  const exportUrl = requestService.getExportUrl();

  return (
    <div className="w-full space-y-5">
      {/* Workbench Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            Provisioning Desk
          </h1>
          <p className="text-xs text-muted-foreground">
            {isOperator
              ? "Access requests assigned to your responsible hospitals"
              : "Active Directory & Exchange mailbox provisioning queue"}
          </p>
        </div>

        {/* Primary Workbench Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={autoAssignMutation.isPending}
              onClick={() => autoAssignMutation.mutate()}
              title="Automatically assign unassigned requests by hospital"
            >
              {autoAssignMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <UserCheck data-icon="inline-start" />
              )}
              <span>
                {autoAssignMutation.isPending ? "Assigning..." : "Auto-assign"}
              </span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<a href={exportUrl} download />}
          >
            <FileSpreadsheet data-icon="inline-start" />
            <span>Export CSV</span>
          </Button>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={() => setIsUploadOpen(true)}
              title="Import PDF Request Form"
            >
              <Upload data-icon="inline-start" />
              <span>Import PDF</span>
            </Button>
          )}
        </div>
      </div>

      {/* Feedback & Error Alerts */}
      {actionNotice && (
        <StatusToast
          tone="success"
          message={actionNotice}
          onClose={() => setActionNotice(null)}
        />
      )}
      {isError && (
        <StatusToast
          tone="error"
          message={
            error instanceof Error
              ? error.message
              : "Failed to fetch access records"
          }
        />
      )}
      {(toggleStatusMutation.error ||
        deleteRecordMutation.error ||
        autoAssignMutation.error) && (
        <StatusToast
          tone="error"
          message={
            toggleStatusMutation.error?.message ||
            deleteRecordMutation.error?.message ||
            autoAssignMutation.error?.message ||
            "Request action failed"
          }
          onClose={() => {
            toggleStatusMutation.reset();
            deleteRecordMutation.reset();
            autoAssignMutation.reset();
          }}
        />
      )}

      {/* Queue Workbench Table */}
      <div className="w-full">
        <RequestsTable
          records={records}
          isLoading={isLoading || isPlaceholderData}
          isFetching={isFetching}
          summary={summaryData}
          onToggleStatus={handleToggleStatus}
          onRequestStatusChange={(record) => setPendingStatusRecord(record)}
          onDeleteRecord={handleDeleteRecord}
          onOpenUpload={() => setIsUploadOpen(true)}
          onOpenView={handleRowClick}
          onRowClick={handleRowClick}
          getViewHref={getViewHref}
          canEdit={canEdit}
          canReopen={user?.role === "admin"}
          isAdmin={isAdmin}
          exportUrl={exportUrl}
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
          assigneeFilter={assigneeFilter}
          onAssigneeFilterChange={(val) => {
            setAssigneeFilter(val);
            setPage(1);
          }}
          assigneeOptions={filterOptions?.assignees}
          sortOption={sortOption}
          onSortOptionChange={handleSortOptionChange}
          onResetFilters={handleResetFilters}
          isOperator={isOperator}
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
          setPage(1);
          if (msg) setActionNotice(msg);
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
            queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
          ]);
        }}
      />

      <AlertDialog
        open={deletingRefNo !== null}
        onOpenChange={(open) =>
          !deleteRecordMutation.isPending && !open && setDeletingRefNo(null)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove request record</AlertDialogTitle>
            <AlertDialogDescription>
              Permanently remove request{" "}
              <span className="font-mono font-semibold text-foreground">
                {deletingRefNo}
              </span>
              ? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteRecordMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteRecordMutation.isPending}
              onClick={() =>
                deletingRefNo && deleteRecordMutation.mutate(deletingRefNo)
              }
            >
              {deleteRecordMutation.isPending ? "Removing..." : "Remove record"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
