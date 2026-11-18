"use client";

import React, { useState, useMemo, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { auditService, type AuditLog } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { Alert } from "@/components/ui/Alert";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/skeleton";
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

  const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLimit = Number(e.target.value);
    setLimit(newLimit);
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
    if (action.startsWith("AUTH_")) return "bg-[#2f5bea]";
    if (
      action.startsWith("DB_") ||
      action.includes("DELETE") ||
      action.includes("CLEAR")
    ) {
      return "bg-[#dc2626]";
    }
    if (action.startsWith("USER_")) return "bg-[#1f8f5f]";
    if (action.startsWith("SYNC_")) return "bg-[#7a4fd6]";
    return "bg-[#667085]";
  };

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
            <select
              value={selectedAction}
              onChange={(e) => {
                setSelectedAction(e.target.value);
                setPage(1);
              }}
              className="w-full px-2.5 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea] cursor-pointer"
            >
              <option value="">All Actions</option>
              <option value="AUTH_LOGIN">AUTH_LOGIN</option>
              <option value="AUTH_LOGIN_FAILED">AUTH_LOGIN_FAILED</option>
              <option value="AUTH_LOGOUT">AUTH_LOGOUT</option>
              <option value="AUTH_CHANGE_PASSWORD">AUTH_CHANGE_PASSWORD</option>
              <option value="USER_CREATE">USER_CREATE</option>
              <option value="USER_UPDATE">USER_UPDATE</option>
              <option value="USER_RESET_PASSWORD">USER_RESET_PASSWORD</option>
              <option value="USER_DELETE">USER_DELETE</option>
              <option value="REQUEST_STATUS_UPDATE">
                REQUEST_STATUS_UPDATE
              </option>
              <option value="REQUEST_DELETE">REQUEST_DELETE</option>
              <option value="DB_CLEAR_REQUESTS">DB_CLEAR_REQUESTS</option>
              <option value="DB_CLEAR_LOGS">DB_CLEAR_LOGS</option>
              <option value="DB_CLEAR_SYNC_HISTORY">
                DB_CLEAR_SYNC_HISTORY
              </option>
              <option value="DB_RESET">DB_RESET</option>
              <option value="SYNC_STARTED">SYNC_STARTED</option>
              <option value="SYNC_CANCELLED">SYNC_CANCELLED</option>
            </select>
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

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#e2e2dc] dark:border-[#283244] text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[#667085] text-[11px]">Page size:</span>
            <select
              value={limit}
              onChange={handleLimitChange}
              className="px-2 py-0.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] cursor-pointer"
            >
              {LIMIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} per page
                </option>
              ))}
            </select>
            <span className="text-[#667085] text-[11px]">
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
        className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden shadow-xs"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/80 dark:bg-[#11151c]/80 text-[#667085] dark:text-[#94a3b8] font-medium">
                <th className="py-2 px-3 font-mono">Timestamp</th>
                <th className="py-2 px-3">Action</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 px-3 font-mono">Target</th>
                <th className="py-2 px-3 font-mono">IP Address</th>
                <th className="py-2 px-3 text-center">Status</th>
                <th className="py-2 px-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
              {loading ? (
                [0, 1, 2, 3, 4, 5].map((row) => (
                  <tr key={row} aria-hidden="true">
                    <td className="py-2.5 px-3">
                      <Skeleton className="h-3.5 w-28" />
                    </td>
                    <td className="py-2.5 px-3">
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td className="py-2.5 px-3">
                      <Skeleton className="h-3.5 w-20" />
                    </td>
                    <td className="py-2.5 px-3">
                      <Skeleton className="h-3.5 w-24" />
                    </td>
                    <td className="py-2.5 px-3">
                      <Skeleton className="h-3.5 w-24" />
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <Skeleton className="h-4 w-16 mx-auto" />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <Skeleton className="h-3.5 w-14 ml-auto" />
                    </td>
                  </tr>
                ))
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#667085]">
                    <Logs className="w-6 h-6 mx-auto mb-1 opacity-40" />
                    <span>No audit records match active criteria.</span>
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-[#f6f6f3]/60 dark:hover:bg-[#202735]/40 transition"
                  >
                    <td className="py-2 px-3 font-mono text-[11px] text-[#667085] whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${getActionDotColor(log.action)}`}
                        />
                        <span>{log.action}</span>
                      </span>
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                          {log.username || "System"}
                        </span>
                        {log.role && (
                          <span className="text-[10px] px-1 py-0.2 rounded bg-[#eeeee9] dark:bg-[#202735] text-[#667085] font-mono uppercase">
                            {log.role}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#667085]">
                      {log.target_type
                        ? `${log.target_type}:${log.target_id || ""}`
                        : "-"}
                    </td>
                    <td className="py-2 px-3 font-mono text-[11px] text-[#667085] whitespace-nowrap">
                      {log.ip_address || "internal"}
                    </td>
                    <td className="py-2 px-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            log.status === "success"
                              ? "bg-[#1f8f5f]"
                              : "bg-[#dc2626]"
                          }`}
                        />
                        <span
                          className={
                            log.status === "success"
                              ? "text-[#1f8f5f]"
                              : "text-[#dc2626]"
                          }
                        >
                          {log.status}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3 text-[#667085]" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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
