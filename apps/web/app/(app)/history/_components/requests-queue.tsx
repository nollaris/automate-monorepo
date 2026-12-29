"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { ASCII_CODE_PATTERN } from "@/lib/validation-patterns";
import {
  requestService,
  type RequestFilterOptionsResponse,
  type RequestsSummaryResponse,
} from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { useDebounce } from "use-debounce";
import {
  parsePositiveIntParam,
  readSearchParam,
  replaceUrlQuery,
  writeSearchParam,
} from "@/lib/url-state";
import { saveListReturnUrl } from "@/lib/list-return-url";
import type { RequestRecord } from "@/types/domain";
import { RequestsTable } from "./requests-table";
import {
  VALID_SCOPES,
  VALID_SORTS,
  type RequestScopeFilter,
  type RequestSortOption,
} from "../_lib/request-filters";
import { StatusConfirmModal } from "./status-confirm-modal";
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

function buildRequestsSearchParams(options: {
  page: number;
  search: string;
  scopeFilter: RequestScopeFilter;
  hospitalFilter: string;
  assigneeFilter?: string;
  sortOption: RequestSortOption;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.page > 1) params.set("page", String(options.page));
  writeSearchParam(params, options.search);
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
  return params;
}

export interface RequestsQueueInitialData {
  records: RequestRecord[];
  columns: string[];
  total: number;
  meta?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
    columns: string[];
  };
}

export interface RequestsQueueProps {
  mode?: "pending" | "history";
  initialData?: RequestsQueueInitialData;
  initialSummary?: RequestsSummaryResponse;
  initialFilters?: RequestFilterOptionsResponse;
  initialParams?: {
    page: number;
    limit: number;
    q: string;
    status: "pending" | "completed";
    scope: RequestScopeFilter;
    hospital: string;
    assignee?: string;
    sortBy: string;
    order: "asc" | "desc";
  };
}

export default function RequestsPage({
  mode = "pending",
  initialData,
  initialSummary,
  initialFilters,
  initialParams,
}: RequestsQueueProps = {}) {
  const isHistory = mode === "history";
  const fixedStatus: "pending" | "completed" = isHistory
    ? "completed"
    : "pending";
  const basePath = isHistory ? "/history" : "/requests";

  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(() =>
    parsePositiveIntParam(searchParams.get("page"), 1),
  );
  const [search, setSearch] = useState(() => readSearchParam(searchParams));
  const [scopeFilter, setScopeFilter] = useState<RequestScopeFilter>(() => {
    const raw = searchParams.get("scope");
    return raw && (VALID_SCOPES as readonly string[]).includes(raw)
      ? (raw as RequestScopeFilter)
      : "all";
  });
  const [hospitalFilter, setHospitalFilter] = useState(() => {
    const raw = searchParams.get("hospital");
    return raw && ASCII_CODE_PATTERN.test(raw) ? raw : "all";
  });
  const [assigneeFilter, setAssigneeFilter] = useState(() => {
    const raw = searchParams.get("assignee");
    return raw && ASCII_CODE_PATTERN.test(raw) ? raw : "all";
  });
  const [sortOption, setSortOption] = useState<RequestSortOption>(() => {
    const raw = searchParams.get("sort");
    return raw && (VALID_SORTS as readonly string[]).includes(raw)
      ? (raw as RequestSortOption)
      : "ref_no_asc";
  });
  const [pendingStatusRecord, setPendingStatusRecord] =
    useState<RequestRecord | null>(null);
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [debouncedSearch] = useDebounce(search, 300);

  useEffect(() => {
    try {
      const notice = sessionStorage.getItem("request_action_notice");
      if (notice) {
        sessionStorage.removeItem("request_action_notice");
        setActionNotice(notice);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    const params = buildRequestsSearchParams({
      page,
      search: debouncedSearch,
      scopeFilter,
      hospitalFilter,
      assigneeFilter,
      sortOption,
    });
    replaceUrlQuery(basePath, params);
  }, [
    basePath,
    page,
    debouncedSearch,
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
      status: fixedStatus,
      scope: scopeFilter,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
      sortBy,
      order,
    }),
    [
      page,
      debouncedSearch,
      fixedStatus,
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

  const matchesInitialList =
    Boolean(initialData) &&
    Boolean(initialParams) &&
    queryParams.page === initialParams!.page &&
    queryParams.limit === initialParams!.limit &&
    queryParams.q === initialParams!.q &&
    queryParams.status === initialParams!.status &&
    queryParams.scope === initialParams!.scope &&
    queryParams.hospital === initialParams!.hospital &&
    queryParams.assignee === initialParams!.assignee &&
    queryParams.sortBy === initialParams!.sortBy &&
    queryParams.order === initialParams!.order;

  const { data, isLoading, isFetching, isPlaceholderData, isError, error } =
    useQuery({
      queryKey: listQueryKey,
      queryFn: ({ signal }) =>
        requestService.getData({
          ...queryParams,
          signal,
        }),
      initialData: matchesInitialList ? initialData : undefined,
      placeholderData: keepPreviousData,
      staleTime: 20_000,
      refetchOnWindowFocus: true,
      refetchInterval: 45_000,
      refetchIntervalInBackground: false,
    });

  const summaryParams = useMemo(
    () => ({
      q: debouncedSearch,
      status: fixedStatus,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
    }),
    [debouncedSearch, fixedStatus, hospitalFilter, isOperator, assigneeFilter],
  );

  const matchesInitialSummary =
    Boolean(initialSummary) &&
    Boolean(initialParams) &&
    summaryParams.q === initialParams!.q &&
    summaryParams.status === initialParams!.status &&
    summaryParams.hospital === initialParams!.hospital &&
    summaryParams.assignee === initialParams!.assignee;

  const { data: summaryData } = useQuery({
    queryKey: requestKeys.summary(summaryParams),
    queryFn: ({ signal }) =>
      requestService.getSummary({
        ...summaryParams,
        signal,
      }),
    initialData: matchesInitialSummary ? initialSummary : undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });

  const { data: filterOptions } = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: ({ signal }) => requestService.getFilterOptions(signal),
    initialData: initialFilters,
    staleTime: 5 * 60_000,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (ref_no: string) => requestService.toggleStatus(ref_no),
  });

  const deleteRecordMutation = useMutation({
    mutationFn: (ref_no: string) => requestService.deleteRecord(ref_no),
    onSuccess: (_res, ref_no) => {
      setDeletingRefNo(null);
      setActionNotice(`ลบคำขอ ${ref_no} เรียบร้อยแล้ว`);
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
          `มอบหมายคำขอที่ยังไม่มีผู้รับผิดชอบแล้ว ${res.assigned_requests} รายการ`,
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

  useEffect(() => {
    if (!isLoading && !isPlaceholderData && data && page > totalPages) {
      setPage(Math.max(1, totalPages));
    }
  }, [isLoading, isPlaceholderData, data, page, totalPages]);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleSearchChange = (newSearch: string) => {
    setSearch(newSearch);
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
    setSortOption("ref_no_asc");
    setPage(1);
  };

  const handleToggleStatus = async (ref_no: string): Promise<void> => {
    if (isSubmittingStatus) return;
    setIsSubmittingStatus(true);
    setStatusError("");

    try {
      const res = await toggleStatusMutation.mutateAsync(ref_no);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.detail(ref_no) }),
        queryClient.invalidateQueries({
          queryKey: requestKeys.auditTrails(ref_no),
        }),
      ]);
      setPendingStatusRecord(null);
      setActionNotice(
        res.status === "completed"
          ? "ดำเนินการเสร็จสิ้นแล้ว"
          : "เปิดคำขอใหม่เรียบร้อยแล้ว",
      );
      router.refresh();
    } catch (err: unknown) {
      setPendingStatusRecord(null);
      setStatusError(
        err instanceof Error && err.message
          ? err.message
          : "ไม่สามารถเปลี่ยนสถานะได้ กรุณาลองใหม่อีกครั้ง",
      );
    } finally {
      setIsSubmittingStatus(false);
    }
  };

  const handleDeleteRecord = (ref_no: string) => {
    setDeletingRefNo(ref_no);
  };

  const getViewHref = useCallback(
    (identifier: string | number) =>
      `${basePath}/${encodeURIComponent(String(identifier))}`,
    [basePath],
  );

  const saveCurrentListReturnUrl = useCallback(() => {
    const currentParams = buildRequestsSearchParams({
      page,
      search,
      scopeFilter,
      hospitalFilter,
      assigneeFilter,
      sortOption,
    });
    const currentListUrl = replaceUrlQuery(basePath, currentParams);
    saveListReturnUrl(basePath, currentListUrl);
  }, [
    page,
    search,
    scopeFilter,
    hospitalFilter,
    assigneeFilter,
    sortOption,
    basePath,
  ]);

  const handleOpenView = useCallback(
    (record: RequestRecord) => {
      const targetKey = record.id ?? record["Ref No"];
      if (targetKey !== undefined && targetKey !== "") {
        saveCurrentListReturnUrl();
        router.push(getViewHref(targetKey));
      }
    },
    [saveCurrentListReturnUrl, router, getViewHref],
  );

  const exportUrl = requestService.getExportUrl();

  return (
    <div className="w-full space-y-5">
      {/* Workbench Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-foreground">
            {isHistory ? "ประวัติคำขอ" : "คิวคำขอ"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {isHistory
              ? isOperator
                ? "คำขอที่ดำเนินการเสร็จสิ้นแล้วในโรงพยาบาลที่คุณรับผิดชอบ"
                : "คำขอเปิดสิทธิ์ที่ดำเนินการเสร็จสิ้นและปิดงานแล้ว"
              : isOperator
                ? "คำขอที่รอดำเนินการในโรงพยาบาลที่คุณรับผิดชอบ"
                : "คิวคำขอเปิดสิทธิ์บัญชีโดเมนและกล่องจดหมายที่รอดำเนินการ"}
          </p>
        </div>

        {/* Primary Workbench Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isHistory && isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={autoAssignMutation.isPending}
              onClick={() => autoAssignMutation.mutate()}
              title="มอบหมายคำขอที่ยังไม่มีผู้รับผิดชอบตามโรงพยาบาลอัตโนมัติ"
            >
              {autoAssignMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <UserCheck data-icon="inline-start" />
              )}
              <span>
                {autoAssignMutation.isPending
                  ? "กำลังมอบหมาย..."
                  : "มอบหมายอัตโนมัติ"}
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
            <span>ส่งออกข้อมูล</span>
          </Button>
          {!isHistory && canEdit && (
            <Button
              type="button"
              size="sm"
              onClick={() => setIsUploadOpen(true)}
              title="นำเข้าแบบฟอร์มคำขอ"
            >
              <Upload data-icon="inline-start" />
              <span>นำเข้าไฟล์</span>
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
            error instanceof Error ? error.message : "ไม่สามารถดึงข้อมูลคำขอได้"
          }
        />
      )}
      {(statusError ||
        deleteRecordMutation.error ||
        autoAssignMutation.error) && (
        <StatusToast
          tone="error"
          message={
            statusError ||
            deleteRecordMutation.error?.message ||
            autoAssignMutation.error?.message ||
            "ดำเนินการไม่สำเร็จ"
          }
          onClose={() => {
            setStatusError("");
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
          onOpenView={handleOpenView}
          getViewHref={getViewHref}
          onBeforeNavigate={saveCurrentListReturnUrl}
          canEdit={canEdit}
          canReopen={user?.role === "admin"}
          mode={mode}
          hideStatusFilter
          isAdmin={isAdmin}
          exportUrl={exportUrl}
          page={page}
          totalPages={totalPages}
          totalRecords={totalRecords}
          onPageChange={handlePageChange}
          onSearchChange={handleSearchChange}
          searchValue={search}
          statusFilter={fixedStatus}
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
        isLoading={isSubmittingStatus}
        onClose={() => !isSubmittingStatus && setPendingStatusRecord(null)}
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
            <AlertDialogTitle>ยืนยันการลบคำขอ</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบคำขอ{" "}
              <span className="font-mono font-semibold text-foreground">
                {deletingRefNo}
              </span>{" "}
              แบบถาวรหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteRecordMutation.isPending}>
              ยกเลิก
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteRecordMutation.isPending}
              onClick={() =>
                deletingRefNo && deleteRecordMutation.mutate(deletingRefNo)
              }
            >
              {deleteRecordMutation.isPending ? "กำลังลบ..." : "ลบคำขอ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
