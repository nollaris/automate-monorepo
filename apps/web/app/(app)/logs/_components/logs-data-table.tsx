"use client";

import React, { useState, useMemo, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { auditService, type AuditLog } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Alert } from "@repo/ui/components/alert";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  DataTable,
  DataTableColumnHeader,
  type ColumnDef,
} from "@repo/ui/components/data-table";
import { LogsHeader } from "./logs-header";
import {
  Logs,
  Search,
  RotateCcw,
  Eye,
  Copy,
  Check,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const LIMIT_OPTIONS = [10, 20, 50, 100];

export function LogsDataTable() {
  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedAction, setSelectedAction] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const debouncedSearch = useDebouncedValue(search, 300);
  const debouncedUser = useDebouncedValue(selectedUser, 300);

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Detail Modal
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [copied, setCopied] = useState(false);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      action: selectedAction || undefined,
      username: debouncedUser || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    }),
    [
      page,
      limit,
      debouncedSearch,
      selectedAction,
      debouncedUser,
      startDate,
      endDate,
    ],
  );

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: logKeys.list(queryParams),
    queryFn: ({ signal }) => auditService.getLogs(queryParams, signal),
    enabled: canViewLogs,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const logs = data?.logs ?? [];
  const totalPages = data?.meta?.total_pages ?? 1;
  const totalLogs = data?.meta?.total ?? 0;
  const loading = isLoading;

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

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    refetch();
  };

  const handleResetFilters = () => {
    setSearch("");
    setSelectedAction("");
    setSelectedUser("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const serializeDetails = (
    val: string | Record<string, unknown> | null,
  ): string => {
    if (!val) return "";
    if (typeof val === "object") {
      return JSON.stringify(val, null, 2);
    }
    return val;
  };

  const handleCopyDetails = (val: string | Record<string, unknown> | null) => {
    const text = serializeDetails(val);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatJson = (val: string | Record<string, unknown> | null) => {
    if (!val) return "";
    if (typeof val === "object") {
      return JSON.stringify(val, null, 2);
    }
    try {
      const parsed = JSON.parse(val);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return val;
    }
  };

  const getActionDotColor = (action: string) => {
    if (action.startsWith("AUTH_")) return "bg-ad-blue";
    if (
      action.startsWith("DB_") ||
      action.includes("DELETE") ||
      action.includes("CLEAR")
    ) {
      return "bg-destructive";
    }
    if (action.startsWith("USER_")) return "bg-done";
    if (action.startsWith("SYNC_")) return "bg-mail-violet";
    return "bg-muted-foreground";
  };

  const columns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        accessorKey: "timestamp",
        header: ({ column }) => (
          <DataTableColumnHeader
            column={column}
            title="Timestamp"
            className="font-mono"
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
            {row.original.timestamp}
          </span>
        ),
      },
      {
        accessorKey: "action",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Action" />
        ),
        cell: ({ row }) => {
          const action = row.original.action;
          return (
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-foreground whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full ${getActionDotColor(action)}`}
              />
              <span>{action}</span>
            </span>
          );
        },
      },
      {
        accessorKey: "username",
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Actor" />
        ),
        cell: ({ row }) => {
          const log = row.original;
          return (
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono font-medium text-foreground">
                {log.username || "System"}
              </span>
              {log.role && (
                <span className="text-[10px] px-1 py-0.5 rounded bg-muted text-muted-foreground font-mono uppercase">
                  {log.role}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: "target",
        enableSorting: false,
        header: () => <span className="font-mono">Target</span>,
        cell: ({ row }) => {
          const log = row.original;
          return (
            <span className="font-mono text-[11px] text-muted-foreground">
              {log.target_type
                ? `${log.target_type}:${log.target_id || ""}`
                : "-"}
            </span>
          );
        },
      },
      {
        accessorKey: "ip_address",
        header: () => <span className="font-mono">IP Address</span>,
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
            {row.original.ip_address || "internal"}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        meta: { headerClassName: "text-center", cellClassName: "text-center whitespace-nowrap" },
        cell: ({ row }) => {
          const status = row.original.status;
          const isSuccess = status === "success";
          return (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isSuccess ? "bg-done" : "bg-destructive"
                }`}
              />
              <span className={isSuccess ? "text-done" : "text-destructive"}>
                {status}
              </span>
            </span>
          );
        },
      },
      {
        id: "details",
        enableSorting: false,
        header: "Details",
        meta: { headerClassName: "text-right", cellClassName: "text-right whitespace-nowrap" },
        cell: ({ row }) => (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setSelectedLog(row.original)}
          >
            <Eye className="w-3 h-3 text-muted-foreground" />
            <span>View</span>
          </Button>
        ),
      },
    ],
    [],
  );

  if (!canViewLogs) {
    return (
      <div className="p-8 text-center bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] shadow-xs max-w-md mx-auto my-12">
        <ShieldAlert className="w-10 h-10 text-[#dc2626] mx-auto mb-2" />
        <h2 className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
          Access restricted
        </h2>
        <p className="text-xs text-[#667085] mt-1">
          Audit logs are strictly restricted to administrators and audit roles.
        </p>
      </div>
    );
  }

  const startRecord = totalLogs === 0 ? 0 : (page - 1) * limit + 1;
  const endRecord = Math.min(page * limit, totalLogs);

  return (
    <div className="space-y-4 w-full">
      <LogsHeader totalLogs={totalLogs} />

      {/* Query Error Banner */}
      {isError && (
        <Alert
          type="error"
          message={
            error instanceof Error ? error.message : "Failed to load audit logs"
          }
        />
      )}

      {/* Alert Notification */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-3 shadow-xs space-y-2.5">
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 text-xs"
        >
          {/* Free-text Search (4 cols) */}
          <div className="lg:col-span-4 relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#667085] pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, username, IP..."
              className="w-full pl-8 pr-3 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
            />
          </div>

          {/* Action Filter (2 cols) */}
          <div className="lg:col-span-2">
            <Select
              value={selectedAction || "__all__"}
              onValueChange={(val) => {
                setSelectedAction(val === "__all__" || !val ? "" : val);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by action">
                <SelectValue placeholder="All Actions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All Actions</SelectItem>
                <SelectItem value="AUTH_LOGIN">AUTH_LOGIN</SelectItem>
                <SelectItem value="AUTH_LOGIN_FAILED">AUTH_LOGIN_FAILED</SelectItem>
                <SelectItem value="AUTH_LOGOUT">AUTH_LOGOUT</SelectItem>
                <SelectItem value="AUTH_CHANGE_PASSWORD">AUTH_CHANGE_PASSWORD</SelectItem>
                <SelectItem value="USER_CREATE">USER_CREATE</SelectItem>
                <SelectItem value="USER_UPDATE">USER_UPDATE</SelectItem>
                <SelectItem value="USER_RESET_PASSWORD">USER_RESET_PASSWORD</SelectItem>
                <SelectItem value="USER_DELETE">USER_DELETE</SelectItem>
                <SelectItem value="REQUEST_STATUS_UPDATE">REQUEST_STATUS_UPDATE</SelectItem>
                <SelectItem value="REQUEST_DELETE">REQUEST_DELETE</SelectItem>
                <SelectItem value="DB_CLEAR_REQUESTS">DB_CLEAR_REQUESTS</SelectItem>
                <SelectItem value="DB_CLEAR_LOGS">DB_CLEAR_LOGS</SelectItem>
                <SelectItem value="DB_CLEAR_SYNC_HISTORY">DB_CLEAR_SYNC_HISTORY</SelectItem>
                <SelectItem value="DB_RESET">DB_RESET</SelectItem>
                <SelectItem value="SYNC_STARTED">SYNC_STARTED</SelectItem>
                <SelectItem value="SYNC_CANCELLED">SYNC_CANCELLED</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Username Filter (2 cols) */}
          <div className="lg:col-span-2">
            <input
              type="text"
              value={selectedUser}
              onChange={(e) => {
                setSelectedUser(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by user..."
              className="w-full px-2.5 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
            />
          </div>

          {/* Date range (4 cols: 2 cols each) */}
          <div className="lg:col-span-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-full px-2 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
              title="Start date"
            />
          </div>
          <div className="lg:col-span-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-full px-2 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
              title="End date"
            />
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-[11px]">Page size:</span>
            <Select
              value={String(limit)}
              onValueChange={(val) => {
                if (!val) return;
                setLimit(Number(val));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-7 min-h-7 px-2 py-0.5" aria-label="Page size">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LIMIT_OPTIONS.map((opt) => (
                  <SelectItem key={opt} value={String(opt)}>
                    {opt} per page
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground text-[11px]">
              Showing {startRecord}–{endRecord} of {totalLogs} events
            </span>
          </div>

          {(search ||
            selectedAction ||
            selectedUser ||
            startDate ||
            endDate) && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Logs Table */}
      <div
        ref={tableContainerRef}
        className="bg-card rounded-md border border-border overflow-hidden shadow-xs"
      >
        {loading ? (
          <div className="p-4 space-y-2.5" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-14" />
              </div>
            ))}
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={logs}
            getRowId={(log) => String(log.id)}
            emptyState={
              <div className="py-10 text-center text-muted-foreground">
                <Logs className="w-6 h-6 mx-auto mb-1 opacity-40" />
                <span>No audit records match active criteria.</span>
              </div>
            }
          />
        )}

        {/* Pagination Toolbar matching requests table */}
        <div className="px-3 py-2 border-t border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between text-xs bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
          <div className="text-[#667085] text-[11px]">
            Page {page} of {totalPages} ({totalLogs.toLocaleString()} events)
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="xs"
              disabled={page <= 1 || loading}
              onClick={() => handlePageChange(page - 1)}
            >
              <ChevronLeft className="w-3 h-3" />
            </Button>
            <Button
              variant="outline"
              size="xs"
              disabled={page >= totalPages || loading}
              onClick={() => handlePageChange(page + 1)}
            >
              <ChevronRight className="w-3 h-3" />
            </Button>
          </div>
        </div>
      </div>

      {/* Audit Log Detail Modal */}
      <Modal
        isOpen={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Detail"
        maxWidth="lg"
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            {/* Metadata strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244]">
                <span className="text-[10px] text-[#667085] block">
                  Event ID
                </span>
                <span className="font-mono font-bold text-[#1d2330] dark:text-[#f3f4f6]">
                  #{selectedLog.id}
                </span>
              </div>
              <div className="p-2 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244]">
                <span className="text-[10px] text-[#667085] block">
                  Timestamp
                </span>
                <span className="font-mono text-[11px] text-[#1d2330] dark:text-[#f3f4f6]">
                  {selectedLog.timestamp}
                </span>
              </div>
              <div className="p-2 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244]">
                <span className="text-[10px] text-[#667085] block">Actor</span>
                <span className="font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                  {selectedLog.username || "System"} (
                  {selectedLog.role || "n/a"})
                </span>
              </div>
              <div className="p-2 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244]">
                <span className="text-[10px] text-[#667085] block">Status</span>
                <span
                  className={`font-semibold ${
                    selectedLog.status === "success"
                      ? "text-[#1f8f5f]"
                      : "text-[#dc2626]"
                  }`}
                >
                  {selectedLog.status.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-[#667085] block">
                  Action Event
                </span>
                <span className="font-mono font-bold text-[#1d2330] dark:text-[#f3f4f6]">
                  {selectedLog.action}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[#667085] block">Target</span>
                <span className="font-mono text-[#667085]">
                  {selectedLog.target_type}: {selectedLog.target_id || "none"}
                </span>
              </div>
            </div>

            {/* JSON / Text Payload */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                  Event Payload
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyDetails(selectedLog.details)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-[#1f8f5f]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy payload</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3 rounded-md bg-[#11151c] text-[#f3f4f6] font-mono text-[11px] overflow-x-auto max-h-72 border border-[#283244] leading-relaxed whitespace-pre-wrap break-all">
                {selectedLog.details
                  ? formatJson(selectedLog.details)
                  : "(No additional payload recorded)"}
              </pre>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setSelectedLog(null)}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
