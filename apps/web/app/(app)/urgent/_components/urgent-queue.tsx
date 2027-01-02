"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { ASCII_CODE_PATTERN } from "@/lib/validation-patterns";
import {
  parsePositiveIntParam,
  readSearchParam,
  replaceUrlQuery,
  writeSearchParam,
} from "@/lib/url-state";
import { saveListReturnUrl } from "@/lib/list-return-url";
import { useAuth } from "@/providers/auth-provider";
import {
  requestService,
  type RequestFilterOptionsResponse,
} from "@/lib/api/requests";
import {
  urgentService,
  type UrgentListResponse,
  type UrgentMatchStatus,
  type UrgentRequestItem,
  type UrgentStatus,
} from "@/lib/api/urgent";
import { requestKeys, urgentKeys } from "@/lib/query-keys";
import { UrgentTable } from "./urgent-table";
import { PageHeader } from "@/components/page-header";
import { StatusToast } from "@/components/status-toast";
import { Button } from "@repo/ui/components/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Spinner } from "@repo/ui/components/spinner";
import { Plus, RefreshCw, Upload } from "lucide-react";

const VALID_URGENT_STATUSES: readonly UrgentStatus[] = [
  "pending",
  "in_progress",
  "completed",
  "cancelled",
];

const VALID_MATCH_STATUSES: readonly UrgentMatchStatus[] = [
  "unmatched",
  "needs_review",
  "matched",
];

function buildUrgentSearchParams(options: {
  page: number;
  search: string;
  statusFilter: "all" | UrgentStatus;
  matchFilter: "all" | UrgentMatchStatus;
  hospitalFilter: string;
  assigneeFilter: string;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.page > 1) params.set("page", String(options.page));
  writeSearchParam(params, options.search);
  if (options.statusFilter !== "all") {
    params.set("status", options.statusFilter);
  }
  if (options.matchFilter !== "all") {
    params.set("match_status", options.matchFilter);
  }
  if (
    options.hospitalFilter !== "all" &&
    ASCII_CODE_PATTERN.test(options.hospitalFilter)
  ) {
    params.set("hospital", options.hospitalFilter);
  }
  if (
    options.assigneeFilter !== "all" &&
    ASCII_CODE_PATTERN.test(options.assigneeFilter)
  ) {
    params.set("assignee", options.assigneeFilter);
  }
  return params;
}

export interface UrgentQueueProps {
  showHeader?: boolean;
  showActions?: boolean;
  initialData?: UrgentListResponse;
  initialFilters?: RequestFilterOptionsResponse;
  initialParams?: {
    page: number;
    limit: number;
    q: string;
    status: string;
    match_status: string;
    hospital: string;
    assignee?: string;
  };
}

export default function UrgentQueue({
  showHeader = true,
  showActions = true,
  initialData,
  initialFilters,
  initialParams,
}: UrgentQueueProps = {}) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";
  const isOperator = user?.role === "operator";

  const [page, setPage] = useState(() =>
    parsePositiveIntParam(searchParams.get("page"), 1),
  );
  const [search, setSearch] = useState(() => readSearchParam(searchParams));
  const [statusFilter, setStatusFilter] = useState<"all" | UrgentStatus>(() => {
    const raw = searchParams.get("status");
    return raw && (VALID_URGENT_STATUSES as readonly string[]).includes(raw)
      ? (raw as UrgentStatus)
      : "all";
  });
  const [matchFilter, setMatchFilter] = useState<"all" | UrgentMatchStatus>(
    () => {
      const raw = searchParams.get("match_status");
      return raw && (VALID_MATCH_STATUSES as readonly string[]).includes(raw)
        ? (raw as UrgentMatchStatus)
        : "all";
    },
  );
  const [hospitalFilter, setHospitalFilter] = useState(() => {
    const raw = searchParams.get("hospital");
    return raw && ASCII_CODE_PATTERN.test(raw) ? raw : "all";
  });
  const [assigneeFilter, setAssigneeFilter] = useState(() => {
    const raw = searchParams.get("assignee");
    return raw && ASCII_CODE_PATTERN.test(raw) ? raw : "all";
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<UrgentRequestItem | null>(
    null,
  );

  const [debouncedSearch] = useDebounce(search, 300);

  useEffect(() => {
    const params = buildUrgentSearchParams({
      page,
      search: debouncedSearch,
      statusFilter,
      matchFilter,
      hospitalFilter,
      assigneeFilter: isOperator ? "all" : assigneeFilter,
    });
    replaceUrlQuery("/urgent", params);
  }, [
    page,
    debouncedSearch,
    statusFilter,
    matchFilter,
    hospitalFilter,
    assigneeFilter,
    isOperator,
  ]);

  const flushAndSaveReturnUrl = () => {
    const params = buildUrgentSearchParams({
      page,
      search,
      statusFilter,
      matchFilter,
      hospitalFilter,
      assigneeFilter: isOperator ? "all" : assigneeFilter,
    });
    const currentListUrl = replaceUrlQuery("/urgent", params);
    saveListReturnUrl("/urgent", currentListUrl);
  };

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      q: debouncedSearch,
      status: statusFilter,
      match_status: matchFilter,
      hospital: hospitalFilter,
      assignee: isOperator ? undefined : assigneeFilter,
    }),
    [
      page,
      debouncedSearch,
      statusFilter,
      matchFilter,
      hospitalFilter,
      assigneeFilter,
      isOperator,
    ],
  );

  const matchesInitialList =
    Boolean(initialData) &&
    Boolean(initialParams) &&
    queryParams.page === initialParams!.page &&
    queryParams.limit === initialParams!.limit &&
    queryParams.q === initialParams!.q &&
    queryParams.status === initialParams!.status &&
    queryParams.match_status === initialParams!.match_status &&
    queryParams.hospital === initialParams!.hospital &&
    queryParams.assignee === initialParams!.assignee;

  const { data, isLoading, isFetching, isPlaceholderData, isError, error } =
    useQuery({
      queryKey: urgentKeys.list(queryParams),
      queryFn: ({ signal }) => urgentService.list({ ...queryParams, signal }),
      initialData: matchesInitialList ? initialData : undefined,
      placeholderData: keepPreviousData,
      staleTime: 20_000,
      refetchOnWindowFocus: true,
      refetchInterval: 45_000,
      refetchIntervalInBackground: false,
    });

  const { data: filterOptions } = useQuery({
    queryKey: requestKeys.filters(),
    queryFn: ({ signal }) => requestService.getFilterOptions(signal),
    initialData: initialFilters,
    staleTime: 5 * 60_000,
  });

  const runMatchMutation = useMutation({
    mutationFn: () => urgentService.runMatching(),
    onSuccess: (res) => {
      setNotice(
        `ตรวจจับคู่แล้ว ${res.checked} รายการ (จับคู่อัตโนมัติ ${res.auto_matched}, รอตรวจสอบ ${res.needs_review})`,
      );
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (item: UrgentRequestItem) => urgentService.delete(item.id),
    onSuccess: (_msg, item) => {
      setDeletingItem(null);
      setNotice(`ลบรายการ ${item.urgent_code} เรียบร้อยแล้ว`);
      if (records.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      queryClient.removeQueries({ queryKey: urgentKeys.detail(item.id) });
    },
    onError: () => {
      setDeletingItem(null);
    },
  });

  const records = useMemo(() => data?.data ?? [], [data]);
  const meta = data?.meta ?? { page: 1, limit: 20, total: 0, total_pages: 1 };

  useEffect(() => {
    if (!isLoading && !isPlaceholderData && data && page > meta.total_pages) {
      setPage(Math.max(1, meta.total_pages));
    }
  }, [isLoading, isPlaceholderData, data, page, meta.total_pages]);

  const handleResetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setMatchFilter("all");
    setHospitalFilter("all");
    setAssigneeFilter("all");
    setPage(1);
  };

  return (
    <div className="w-full space-y-5">
      {/* Workbench Header */}
      {showHeader ? (
        <PageHeader
          title="งานเร่งด่วน"
          description="คำขอเร่งด่วนที่ยังไม่มีเลขที่คำขอใน Portal สามารถอัปโหลด PDF และจับคู่ย้อนหลังหลังซิงก์ได้"
          actions={
            showActions ? (
              <>
                {isAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={runMatchMutation.isPending}
                    onClick={() => runMatchMutation.mutate()}
                  >
                    {runMatchMutation.isPending ? (
                      <Spinner data-icon="inline-start" />
                    ) : (
                      <RefreshCw data-icon="inline-start" />
                    )}
                    <span>รันจับคู่</span>
                  </Button>
                )}
                {canEdit && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <Link
                          href="/urgent/new"
                          onClick={flushAndSaveReturnUrl}
                        />
                      }
                    >
                      <Plus data-icon="inline-start" />
                      <span>กรอกเอง</span>
                    </Button>
                    <Button
                      size="sm"
                      nativeButton={false}
                      render={
                        <Link
                          href="/urgent/upload"
                          onClick={flushAndSaveReturnUrl}
                        />
                      }
                    >
                      <Upload data-icon="inline-start" />
                      <span>อัปโหลด PDF</span>
                    </Button>
                  </>
                )}
              </>
            ) : undefined
          }
        />
      ) : (
        showActions && (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={runMatchMutation.isPending}
                onClick={() => runMatchMutation.mutate()}
              >
                {runMatchMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <RefreshCw data-icon="inline-start" />
                )}
                <span>รันจับคู่</span>
              </Button>
            )}
            {canEdit && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  nativeButton={false}
                  render={
                    <Link href="/urgent/new" onClick={flushAndSaveReturnUrl} />
                  }
                >
                  <Plus data-icon="inline-start" />
                  <span>กรอกเอง</span>
                </Button>
                <Button
                  size="sm"
                  nativeButton={false}
                  render={
                    <Link
                      href="/urgent/upload"
                      onClick={flushAndSaveReturnUrl}
                    />
                  }
                >
                  <Upload data-icon="inline-start" />
                  <span>อัปโหลด PDF</span>
                </Button>
              </>
            )}
          </div>
        )
      )}

      {/* Feedback & Error Alerts */}
      {notice && (
        <StatusToast
          tone="success"
          message={notice}
          onClose={() => setNotice(null)}
        />
      )}
      {(isError || runMatchMutation.error || deleteMutation.error) && (
        <StatusToast
          tone="error"
          message={
            (error instanceof Error ? error.message : "") ||
            runMatchMutation.error?.message ||
            deleteMutation.error?.message ||
            "เกิดข้อผิดพลาด"
          }
          onClose={() => {
            runMatchMutation.reset();
            deleteMutation.reset();
          }}
        />
      )}

      {/* Queue Workbench Table */}
      <div className="w-full">
        <UrgentTable
          records={records}
          isLoading={isLoading || isPlaceholderData}
          isFetching={isFetching}
          isAdmin={isAdmin}
          isOperator={isOperator}
          page={meta.page}
          totalPages={meta.total_pages}
          totalRecords={meta.total}
          onPageChange={setPage}
          searchValue={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          statusFilter={statusFilter}
          onStatusFilterChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          matchFilter={matchFilter}
          onMatchFilterChange={(val) => {
            setMatchFilter(val);
            setPage(1);
          }}
          hospitalFilter={hospitalFilter}
          onHospitalFilterChange={(val) => {
            setHospitalFilter(val);
            setPage(1);
          }}
          hospitalOptions={filterOptions?.hospitals}
          assigneeFilter={assigneeFilter}
          onAssigneeFilterChange={(val) => {
            setAssigneeFilter(val);
            setPage(1);
          }}
          assigneeOptions={filterOptions?.assignees}
          onResetFilters={handleResetFilters}
          onBeforeNavigate={flushAndSaveReturnUrl}
          onDeleteClick={setDeletingItem}
          deletingId={
            deleteMutation.isPending
              ? (deleteMutation.variables?.id ?? null)
              : null
          }
        />
      </div>

      <ConfirmDialog
        open={deletingItem !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingItem(null);
        }}
        title="ยืนยันการลบงานเร่งด่วน"
        description={
          <>
            ต้องการลบรายการ{" "}
            <span className="font-mono font-semibold text-foreground">
              {deletingItem?.urgent_code}
            </span>
            {deletingItem?.name_th || deletingItem?.name_en
              ? ` (${deletingItem?.name_th || deletingItem?.name_en})`
              : ""}{" "}
            แบบถาวรหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
          </>
        }
        confirmLabel="ลบรายการ"
        loadingLabel="กำลังลบ..."
        isLoading={deleteMutation.isPending}
        onConfirm={() => deletingItem && deleteMutation.mutate(deletingItem)}
      />
    </div>
  );
}
