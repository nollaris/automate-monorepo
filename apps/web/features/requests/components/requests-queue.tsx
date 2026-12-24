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
import { useAuth } from "@/providers/auth-provider";
import { requestService } from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { useDebounce } from "use-debounce";
import type { RequestRecord } from "@/types/domain";
import { RequestsTable } from "./requests-table";
import {
  VALID_SCOPES,
  VALID_SORTS,
  type RequestScopeFilter,
  type RequestSortOption,
} from "../types/request-filters";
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
  basePath: string;
  page: number;
  search: string;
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
  return qs ? `${options.basePath}?${qs}` : options.basePath;
}

export interface RequestsQueueProps {
  mode?: "pending" | "history";
}

export default function RequestsPage({
  mode = "pending",
}: RequestsQueueProps = {}) {
  const isHistory = mode === "history";
  const fixedStatus: "pending" | "completed" = isHistory
    ? "completed"
    : "pending";
  const basePath = isHistory ? "/history" : "/requests";

  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [scopeFilter, setScopeFilter] = useState<RequestScopeFilter>("all");
  const [hospitalFilter, setHospitalFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [sortOption, setSortOption] = useState<RequestSortOption>("ref_no_asc");
  const [pendingStatusRecord, setPendingStatusRecord] =
    useState<RequestRecord | null>(null);
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const hasInitializedUrlRef = useRef(false);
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
      basePath,
      page,
      search: debouncedSearch,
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
      status: fixedStatus,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
    }),
    [debouncedSearch, fixedStatus, hospitalFilter, isOperator, assigneeFilter],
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
          onOpenView={handleRowClick}
          onRowClick={handleRowClick}
          getViewHref={getViewHref}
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
