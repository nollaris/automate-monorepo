"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { auditService, type AuditLog } from "@/lib/api";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
import { LogsHeader } from "./logs-header";
import {
  Logs,
  Search,
  RotateCcw,
  Eye,
  Copy,
  Check,
  ShieldAlert,
  Loader2,
  Calendar,
  Filter,
} from "lucide-react";

const LIMIT_OPTIONS = [10, 20, 50, 100];

export function LogsDataTable() {
  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);
  const [limit, setLimit] = useState(20);

  // Filters
  const [search, setSearch] = useState("");
  const [selectedAction, setSelectedAction] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Detail Modal
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [copied, setCopied] = useState(false);

  // Infinite scroll observer sentinel
  const observerTarget = useRef<HTMLDivElement | null>(null);

  // Keep a ref to prevent concurrent fetches
  const fetchingRef = useRef(false);

  const fetchLogs = useCallback(
    async (targetPage = 1, append = false, currentLimit = limit) => {
      if (!canViewLogs || fetchingRef.current) return;
      fetchingRef.current = true;

      if (append) {
        setLoadingMore(true);
      } else {
        setInitialLoading(true);
      }

      try {
        const res = await auditService.getLogs({
          page: targetPage,
          limit: currentLimit,
          search: search || undefined,
          action: selectedAction || undefined,
          username: selectedUser || undefined,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        });

        if (append) {
          setLogs((prev) => [...prev, ...res.logs]);
        } else {
          setLogs(res.logs);
        }

        if (res.meta) {
          setPage(res.meta.page);
          setTotalPages(res.meta.total_pages);
          setTotalLogs(res.meta.total);
        }
      } catch (err: any) {
        setNotification({
          type: "error",
          message: err.message || "Failed to load audit logs",
        });
      } finally {
        setInitialLoading(false);
        setLoadingMore(false);
        fetchingRef.current = false;
      }
    },
    [canViewLogs, limit, search, selectedAction, selectedUser, startDate, endDate],
  );

  // Initial fetch and fetch when filters or limit change (resets to page 1)
  useEffect(() => {
    fetchLogs(1, false, limit);
  }, [fetchLogs, limit]);

  // Infinite scroll intersection observer
  useEffect(() => {
    const target = observerTarget.current;
    if (!target) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries[0].isIntersecting &&
          !fetchingRef.current &&
          !initialLoading &&
          !loadingMore &&
          page < totalPages
        ) {
          fetchLogs(page + 1, true, limit);
        }
      },
      {
        root: null,
        rootMargin: "200px",
        threshold: 0.1,
      },
    );

    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [fetchLogs, initialLoading, loadingMore, page, totalPages, limit]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchLogs(1, false, limit);
  };

  const handleResetFilters = () => {
    setSearch("");
    setSelectedAction("");
    setSelectedUser("");
    setStartDate("");
    setEndDate("");
  };

  const handleLimitChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newLimit = Number(e.target.value);
    setLimit(newLimit);
  };

  const handleCopyDetails = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatJson = (val: string) => {
    try {
      const parsed = JSON.parse(val);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return val;
    }
  };

  const getActionBadgeColor = (action: string) => {
    if (action.startsWith("AUTH_")) {
      return "bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800";
    }
    if (action.startsWith("DB_") || action.includes("DELETE") || action.includes("CLEAR")) {
      return "bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800";
    }
    if (action.startsWith("USER_")) {
      return "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800";
    }
    if (action.startsWith("SYNC_")) {
      return "bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800";
    }
    if (action.startsWith("REQUEST_")) {
      return "bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800";
    }
    return "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700";
  };

  if (!canViewLogs) {
    return (
      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm max-w-md mx-auto my-12">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Access Restricted</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Audit logs are strictly restricted to users with <strong>admin</strong> or <strong>audit</strong> roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <LogsHeader totalLogs={totalLogs} />

      {/* Alert Notification */}
      {notification && (
        <Alert
          type={notification.type}
          message={notification.message}
          onClose={() => setNotification(null)}
        />
      )}

      {/* Filter / Search Bar */}
      <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-sm backdrop-blur-sm space-y-3">
        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Free-text Search */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, details, username, IP..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
            />
          </div>

          {/* Action Filter */}
          <div>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
            >
              <option value="">All Actions</option>
              <option value="AUTH_LOGIN">AUTH_LOGIN</option>
              <option value="AUTH_LOGOUT">AUTH_LOGOUT</option>
              <option value="USER_CREATE">USER_CREATE</option>
              <option value="USER_UPDATE">USER_UPDATE</option>
              <option value="USER_DELETE">USER_DELETE</option>
              <option value="REQUEST_STATUS_TOGGLE">REQUEST_STATUS_TOGGLE</option>
              <option value="REQUEST_DELETE">REQUEST_DELETE</option>
              <option value="REQUEST_CLEAR_ALL">REQUEST_CLEAR_ALL</option>
              <option value="SYNC_TRIGGERED">SYNC_TRIGGERED</option>
              <option value="CONFIG_UPDATE">CONFIG_UPDATE</option>
            </select>
          </div>

          {/* Username Filter */}
          <div>
            <input
              type="text"
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              placeholder="Filter by username"
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
            />
          </div>

          {/* Start Date */}
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full pl-8 pr-2 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
              title="From date"
            />
          </div>

          {/* End Date */}
          <div className="relative">
            <Calendar className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full pl-8 pr-2 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
              title="To date"
            />
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-2xs uppercase font-medium">Standard Limit:</span>
            <select
              value={limit}
              onChange={handleLimitChange}
              className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-1 focus:ring-primary"
            >
              {LIMIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt} per load
                </option>
              ))}
            </select>
            <span className="text-slate-400 text-2xs">
              Showing {logs.length} of {totalLogs} events
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
            <button
              type="button"
              onClick={() => fetchLogs(1, false, limit)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-primary text-white hover:bg-primary/90 shadow-sm transition cursor-pointer"
            >
              <Filter className="w-3 h-3" /> Apply Filters
            </button>
          </div>
        </div>
      </div>

      {/* Logs Table Container */}
      <div className="bg-white dark:bg-slate-900/80 rounded-2xl border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-sm backdrop-blur-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-2xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Actor</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">IP Address</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-xs">
              {initialLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-primary" />
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <Logs className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    No audit log records found matching your filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-2xs text-slate-500 whitespace-nowrap">
                      {log.timestamp}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md font-mono text-2xs font-semibold border ${getActionBadgeColor(
                          log.action,
                        )}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {log.username || "System"}
                        </span>
                        {log.role && (
                          <span className="text-2xs px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono">
                            {log.role}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-2xs text-slate-600 dark:text-slate-400">
                      {log.target_type ? `${log.target_type}:${log.target_id || ""}` : "-"}
                    </td>
                    <td className="py-3 px-4 font-mono text-2xs text-slate-500 whitespace-nowrap">
                      {log.ip_address || "internal"}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.status === "success" ? (
                        <span className="inline-flex items-center gap-1 text-2xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <Check className="w-3 h-3" /> success
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-2xs font-semibold text-rose-600 dark:text-rose-400">
                          failure
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-2xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                      >
                        <Eye className="w-3 h-3" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Infinite Scroll Sentinel & Loading Indicator */}
        <div ref={observerTarget} className="py-4 text-center border-t border-slate-100 dark:border-slate-800">
          {loadingMore && (
            <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-1">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              Loading more events (page {page + 1} of {totalPages})...
            </div>
          )}
          {!loadingMore && page >= totalPages && logs.length > 0 && (
            <span className="text-2xs text-slate-400 dark:text-slate-500">
              All {totalLogs} events loaded
            </span>
          )}
        </div>
      </div>

      {/* MODAL: Audit Log Detail View */}
      <Modal
        isOpen={selectedLog !== null}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Details"
        maxWidth="lg"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-2xs text-slate-400 block font-medium">Event ID</span>
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                  #{selectedLog.id}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-2xs text-slate-400 block font-medium">Timestamp</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {selectedLog.timestamp}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-2xs text-slate-400 block font-medium">Actor / User</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {selectedLog.username || "System"} ({selectedLog.role || "n/a"})
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                <span className="text-2xs text-slate-400 block font-medium">Status</span>
                <span
                  className={`font-semibold ${
                    selectedLog.status === "success" ? "text-emerald-600" : "text-rose-600"
                  }`}
                >
                  {selectedLog.status.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <span className="text-2xs text-slate-400 block font-medium">Action Event</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {selectedLog.action}
                </span>
              </div>
              <div className="text-right">
                <span className="text-2xs text-slate-400 block font-medium">Target</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {selectedLog.target_type}: {selectedLog.target_id || "none"}
                </span>
              </div>
            </div>

            {/* JSON / Text Details Payload */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Event Payload & Details
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyDetails(selectedLog.details)}
                  className="inline-flex items-center gap-1 text-2xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Payload
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 font-mono text-2xs overflow-x-auto max-h-72 border border-slate-800 leading-relaxed whitespace-pre-wrap break-all">
                {selectedLog.details ? formatJson(selectedLog.details) : "(No additional payload recorded)"}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 text-xs font-medium rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
