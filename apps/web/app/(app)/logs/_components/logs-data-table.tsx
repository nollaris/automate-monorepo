"use client";

import React, { useState, useMemo, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { auditService, type AuditLog } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { formatThaiDateTime } from "@/lib/date";
import { AppDialog } from "@/components/app-dialog";
import { FormField } from "@/components/form-field";
import { StatusAlert } from "@/components/status-alert";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  DataTable,
  DataTablePagination,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import { LogsHeader } from "./logs-header";
import { getLogColumns, LOG_COLUMN_LABELS } from "./columns";
import {
  Logs,
  Search,
  RotateCcw,
  Copy,
  Check,
  ShieldAlert,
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

  const columns = useMemo(
    () => getLogColumns({ onSelectLog: setSelectedLog }),
    [],
  );

  if (!canViewLogs) {
    return (
      <div className="p-8 text-center bg-card rounded-md border border-border shadow-xs max-w-md mx-auto my-12">
        <ShieldAlert className="w-10 h-10 text-destructive mx-auto mb-2" />
        <h2 className="text-sm font-semibold text-foreground">
          Access restricted
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Audit logs are strictly restricted to administrators and audit roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full">
      <LogsHeader totalLogs={totalLogs} />

      {/* Query Error Banner */}
      {isError && (
        <StatusAlert
          tone="error"
          message={
            error instanceof Error ? error.message : "Failed to load audit logs"
          }
        />
      )}

      {/* Filter Toolbar */}
      <div className="bg-card rounded-md border border-border p-3 shadow-xs space-y-2.5">
        <form
          onSubmit={handleSearchSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 text-xs"
        >
          {/* Free-text Search (4 cols) */}
          <div className="lg:col-span-4">
            <FormField
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search action, username, IP..."
              icon={<Search className="w-3.5 h-3.5" />}
              className="py-1 text-xs sm:text-xs h-8"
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
                <SelectValue placeholder="All Actions">{selectedAction || "All Actions"}</SelectValue>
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
            <Input
              type="text"
              value={selectedUser}
              onChange={(e) => {
                setSelectedUser(e.target.value);
                setPage(1);
              }}
              placeholder="Filter by user..."
              className="py-1 text-xs sm:text-xs h-8"
            />
          </div>

          {/* Date range (4 cols: 2 cols each) */}
          <div className="lg:col-span-2">
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="py-1 text-xs sm:text-xs h-8"
              title="Start date"
            />
          </div>
          <div className="lg:col-span-2">
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="py-1 text-xs sm:text-xs h-8"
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
          </div>

          {(search ||
            selectedAction ||
            selectedUser ||
            startDate ||
            endDate) && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={handleResetFilters}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </Button>
          )}
        </div>
      </div>

      {/* Logs Table */}
      <div ref={tableContainerRef}>
        <DataTable
          columns={columns}
          data={logs}
          getRowId={(log) => String(log.id)}
          features={{ enableSorting: false, enableHiding: true }}
          isLoading={loading}
          loadingRows={6}
          toolbar={(table) => (
            <div className="flex items-center justify-end">
              <DataTableViewOptions
                table={table}
                columnLabels={LOG_COLUMN_LABELS}
              />
            </div>
          )}
          emptyState={
            <div className="py-10 text-center text-muted-foreground">
              <Logs className="w-6 h-6 mx-auto mb-1 opacity-40" />
              <span>No audit records match active criteria.</span>
            </div>
          }
          footer={() => (
            <DataTablePagination
              page={page}
              totalPages={totalPages}
              totalRecords={totalLogs}
              visibleCount={logs.length}
              onPageChange={handlePageChange}
              isLoading={loading}
              itemLabel="events"
            />
          )}
        />
      </div>

      {/* Audit Log Detail Modal */}
      <AppDialog
        open={selectedLog !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
        title="Audit Event Detail"
        maxWidth="lg"
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            {/* Metadata strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-background border border-border">
                <span className="text-[10px] text-muted-foreground block">
                  Event ID
                </span>
                <span className="font-mono font-bold text-foreground">
                  #{selectedLog.id}
                </span>
              </div>
              <div className="p-2 rounded bg-background border border-border">
                <span className="text-[10px] text-muted-foreground block">
                  Timestamp
                </span>
                <span className="font-mono text-[11px] text-foreground">
                  {formatThaiDateTime(selectedLog.timestamp, {
                    includeSeconds: true,
                  })}
                </span>
              </div>
              <div className="p-2 rounded bg-background border border-border">
                <span className="text-[10px] text-muted-foreground block">Actor</span>
                <span className="font-mono font-medium text-foreground">
                  {selectedLog.username || "System"} (
                  {selectedLog.role || "n/a"})
                </span>
              </div>
              <div className="p-2 rounded bg-background border border-border">
                <span className="text-[10px] text-muted-foreground block">Status</span>
                <span
                  className={`font-semibold ${
                    selectedLog.status === "success"
                      ? "text-done"
                      : "text-destructive"
                  }`}
                >
                  {selectedLog.status.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded bg-background border border-border flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-muted-foreground block">
                  Action Event
                </span>
                <span className="font-mono font-bold text-foreground">
                  {selectedLog.action}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground block">Target</span>
                <span className="font-mono text-muted-foreground">
                  {selectedLog.target_type}: {selectedLog.target_id || "none"}
                </span>
              </div>
            </div>

            {/* JSON / Text Payload */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-foreground">
                  Event Payload
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => handleCopyDetails(selectedLog.details)}
                  className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-done" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy payload</span>
                    </>
                  )}
                </Button>
              </div>
              <pre className="p-3 rounded-md bg-terminal text-terminal-foreground font-mono text-[11px] overflow-x-auto max-h-72 border border-terminal-border leading-relaxed whitespace-pre-wrap break-all">
                {selectedLog.details
                  ? formatJson(selectedLog.details)
                  : "(No additional payload recorded)"}
              </pre>
            </div>

            <div className="flex justify-end pt-2 border-t border-border">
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
      </AppDialog>
    </div>
  );
}
