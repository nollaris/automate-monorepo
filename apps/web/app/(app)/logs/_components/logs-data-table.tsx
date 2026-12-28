"use client";

import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { auditService, type AuditLogResponse } from "@/lib/api/audit";
import { logKeys } from "@/lib/query-keys";
import { getAuditActionLabel } from "@/lib/display-labels";
import { useDebounce } from "use-debounce";
import {
  parsePositiveIntParam,
  readSearchParam,
  replaceUrlQuery,
  writeSearchParam,
} from "@/lib/url-state";
import { StatusToast } from "@/components/status-toast";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { getLogColumns, LOG_COLUMN_LABELS } from "./columns";
import { Logs, RotateCcw, Search, ShieldAlert, X } from "lucide-react";

const VALID_LIMITS = [20, 50, 100] as const;

function buildLogsSearchParams(options: {
  page: number;
  limit: number;
  search: string;
  selectedAction: string;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.page > 1) params.set("page", String(options.page));
  if (options.limit !== 20) params.set("limit", String(options.limit));
  writeSearchParam(params, options.search);
  if (options.selectedAction) params.set("action", options.selectedAction);
  return params;
}

interface LogsDataTableProps {
  initialData?: AuditLogResponse;
  initialFilters?: {
    page: number;
    limit: number;
    search?: string;
    action?: string;
  };
}

export function LogsDataTable({
  initialData,
  initialFilters,
}: LogsDataTableProps = {}) {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  const [page, setPage] = useState(
    () => initialFilters?.page ?? parsePositiveIntParam(searchParams.get("page"), 1),
  );
  const [limit, setLimit] = useState(() => {
    if (initialFilters?.limit) return initialFilters.limit;
    const parsed = Number(searchParams.get("limit"));
    return (VALID_LIMITS as readonly number[]).includes(parsed) ? parsed : 20;
  });

  const [search, setSearch] = useState(
    () => initialFilters?.search ?? readSearchParam(searchParams),
  );
  const [selectedAction, setSelectedAction] = useState(
    () => initialFilters?.action ?? searchParams.get("action") ?? "",
  );

  const [debouncedSearch] = useDebounce(search, 300);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const params = buildLogsSearchParams({
      page,
      limit,
      search: debouncedSearch,
      selectedAction,
    });
    replaceUrlQuery("/logs", params);
  }, [page, limit, debouncedSearch, selectedAction]);

  const flushSearchToUrl = useCallback(() => {
    const params = buildLogsSearchParams({
      page,
      limit,
      search,
      selectedAction,
    });
    replaceUrlQuery("/logs", params);
  }, [page, limit, search, selectedAction]);

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      action: selectedAction || undefined,
    }),
    [page, limit, debouncedSearch, selectedAction],
  );

  const matchesInitial =
    Boolean(initialData) &&
    Boolean(initialFilters) &&
    queryParams.page === initialFilters!.page &&
    queryParams.limit === initialFilters!.limit &&
    queryParams.search === initialFilters!.search &&
    queryParams.action === initialFilters!.action;

  const { data, isLoading, isFetching, isPlaceholderData, isError, error } =
    useQuery({
      queryKey: logKeys.list(queryParams),
      queryFn: ({ signal }) => auditService.getLogs(queryParams, signal),
      initialData: matchesInitial ? initialData : undefined,
      enabled: canViewLogs,
      placeholderData: keepPreviousData,
      refetchOnWindowFocus: false,
      refetchInterval: false,
    });

  const logs = data?.logs ?? [];
  const totalPages = data?.meta?.total_pages ?? 1;
  const totalLogs = data?.meta?.total ?? 0;
  const loading = isLoading || isPlaceholderData;

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === page || isFetching)
      return;
    setPage(newPage);
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setSelectedAction("");
    setPage(1);
  };

  const getViewHref = useCallback((id: number) => `/logs/${id}`, []);

  const columns = useMemo(() => getLogColumns({ getViewHref }), [getViewHref]);

  const hasActiveFilters = Boolean(search || selectedAction);

  if (!canViewLogs) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                บันทึกการใช้งานเปิดให้ดูได้เฉพาะผู้ดูแลระบบและผู้ตรวจสอบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      {isError && (
        <StatusToast
          tone="error"
          message={
            error instanceof Error
              ? error.message
              : "ไม่สามารถโหลดบันทึกการใช้งานได้"
          }
        />
      )}

      <div
        ref={tableContainerRef}
        onClickCapture={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("a[href^='/logs/']")) {
            flushSearchToUrl();
          }
        }}
      >
        <DataTable
          columns={columns}
          data={logs}
          getRowId={(log) => String(log.id)}
          features={{ enableSorting: false, enableHiding: true }}
          isLoading={loading}
          loadingRows={6}
          toolbar={(table) => (
            <DataTableToolbar
              actions={
                <DataTableViewOptions
                  table={table}
                  columnLabels={LOG_COLUMN_LABELS}
                  label="คอลัมน์"
                />
              }
            >
              <InputGroup className="w-full sm:w-72">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="ค้นหากิจกรรม ชื่อผู้ใช้ หรือที่อยู่เครือข่าย..."
                  aria-label="ค้นหาบันทึกการใช้งาน"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => {
                        setSearch("");
                        setPage(1);
                      }}
                      aria-label="ล้างคำค้นหา"
                    >
                      <X />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>

              <Select
                value={selectedAction || "__all__"}
                onValueChange={(val) => {
                  setSelectedAction(val === "__all__" || !val ? "" : val);
                  setPage(1);
                }}
              >
                <SelectTrigger
                  className="w-full sm:w-56"
                  aria-label="กรองตามกิจกรรม"
                >
                  <SelectValue placeholder="กิจกรรมทั้งหมด">
                    {selectedAction
                      ? getAuditActionLabel(selectedAction)
                      : "กิจกรรมทั้งหมด"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">กิจกรรมทั้งหมด</SelectItem>
                  <SelectItem value="AUTH_LOGIN">เข้าสู่ระบบ</SelectItem>
                  <SelectItem value="AUTH_LOGIN_FAILED">
                    เข้าสู่ระบบไม่สำเร็จ
                  </SelectItem>
                  <SelectItem value="AUTH_LOGOUT">ออกจากระบบ</SelectItem>
                  <SelectItem value="AUTH_CHANGE_PASSWORD">
                    เปลี่ยนรหัสผ่าน
                  </SelectItem>
                  <SelectItem value="USER_CREATE">สร้างผู้ใช้งาน</SelectItem>
                  <SelectItem value="USER_UPDATE">แก้ไขผู้ใช้งาน</SelectItem>
                  <SelectItem value="USER_RESET_PASSWORD">
                    รีเซ็ตรหัสผ่านผู้ใช้งาน
                  </SelectItem>
                  <SelectItem value="USER_DELETE">ลบผู้ใช้งาน</SelectItem>
                  <SelectItem value="REQUEST_STATUS_UPDATE">
                    อัปเดตสถานะคำขอ
                  </SelectItem>
                  <SelectItem value="REQUEST_DELETE">ลบคำขอ</SelectItem>
                  <SelectItem value="DB_CLEAR_REQUESTS">
                    ล้างคำขอทั้งหมด
                  </SelectItem>
                  <SelectItem value="DB_CLEAR_LOGS">
                    ล้างบันทึกการใช้งาน
                  </SelectItem>
                  <SelectItem value="DB_CLEAR_SYNC_HISTORY">
                    ล้างประวัติการซิงก์
                  </SelectItem>
                  <SelectItem value="DB_RESET">รีเซ็ตฐานข้อมูล</SelectItem>
                  <SelectItem value="SYNC_STARTED">เริ่มซิงก์ข้อมูล</SelectItem>
                  <SelectItem value="SYNC_COMPLETED">
                    ซิงก์ข้อมูลสำเร็จ
                  </SelectItem>
                  <SelectItem value="SYNC_FAILED">ซิงก์ข้อมูลล้มเหลว</SelectItem>
                  <SelectItem value="SYNC_CANCELLED">
                    ยกเลิกการซิงก์ข้อมูล
                  </SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcw data-icon="inline-start" />
                  <span>ล้างตัวกรอง</span>
                </Button>
              )}
            </DataTableToolbar>
          )}
          emptyState={
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Logs />
                </EmptyMedia>
                <EmptyTitle>ไม่พบข้อมูลบันทึกการใช้งาน</EmptyTitle>
                <EmptyDescription>
                  ไม่พบรายการที่ตรงกับเงื่อนไขการค้นหาที่เลือก
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          }
          footer={() => (
            <DataTablePagination
              page={page}
              totalPages={totalPages}
              totalRecords={totalLogs}
              visibleCount={logs.length}
              pageSize={limit}
              pageSizeOptions={[20, 50, 100]}
              onPageChange={handlePageChange}
              onPageSizeChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              isLoading={loading}
              itemLabel="รายการ"
            />
          )}
        />
      </div>
    </div>
  );
}
