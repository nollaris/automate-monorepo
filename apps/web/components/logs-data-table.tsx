"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { auditService, type AuditLog } from "@/lib/api";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/ui/modal";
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

export function LogsDataTable() {
    const { user } = useAuth();
    const canViewLogs = user?.role === "admin" || user?.role === "audit";

    const [logs, setLogs] = useState<AuditLog[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalLogs, setTotalLogs] = useState(0);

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

    const fetchLogs = useCallback(
        async (targetPage = 1) => {
            if (!canViewLogs) return;
            try {
                setLoading(true);
                const res = await auditService.getLogs({
                    page: targetPage,
                    limit: 25,
                    search: search || undefined,
                    action: selectedAction || undefined,
                    username: selectedUser || undefined,
                    start_date: startDate || undefined,
                    end_date: endDate || undefined,
                });
                setLogs(res.logs);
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
                setLoading(false);
            }
        },
        [canViewLogs, search, selectedAction, selectedUser, startDate, endDate],
    );

    useEffect(() => {
        fetchLogs(1);
    }, [fetchLogs]);

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        fetchLogs(1);
    };

    const handleResetFilters = () => {
        setSearch("");
        setSelectedAction("");
        setSelectedUser("");
        setStartDate("");
        setEndDate("");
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
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                            Audit Logs
                        </h1>
                        <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                            {totalLogs.toLocaleString()} Events
                        </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
                        Real-time immutable audit trail of authentication events, user management, sync jobs, and database actions.
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => fetchLogs(page)}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition shadow-2xs cursor-pointer"
                    >
                        <RotateCcw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                        Refresh Logs
                    </button>
                </div>
            </div>

            {/* Notifications */}
            {notification && (
                <Alert
                    type={notification.type}
                    message={notification.message}
                    onClose={() => setNotification(null)}
                />
            )}

            {/* Filter Toolbar Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border border-slate-100 dark:border-slate-800 shadow-2xs space-y-4">
                <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {/* Search Box */}
                    <div className="relative lg:col-span-2">
                        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search action, details, Ref No, user..."
                            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                        />
                    </div>

                    {/* Action Filter */}
                    <div>
                        <select
                            value={selectedAction}
                            onChange={(e) => setSelectedAction(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                        >
                            <option value="">All Action Types</option>
                            <option value="AUTH_LOGIN">AUTH_LOGIN</option>
                            <option value="AUTH_LOGOUT">AUTH_LOGOUT</option>
                            <option value="AUTH_LOGIN_FAILED">AUTH_LOGIN_FAILED</option>
                            <option value="AUTH_CHANGE_PASSWORD">AUTH_CHANGE_PASSWORD</option>
                            <option value="REQUEST_STATUS_UPDATE">REQUEST_STATUS_UPDATE</option>
                            <option value="REQUEST_DELETE">REQUEST_DELETE</option>
                            <option value="REQUEST_UPLOAD_PDF">REQUEST_UPLOAD_PDF</option>
                            <option value="SYNC_STARTED">SYNC_STARTED</option>
                            <option value="SYNC_COMPLETED">SYNC_COMPLETED</option>
                            <option value="SYNC_CANCELLED">SYNC_CANCELLED</option>
                            <option value="USER_CREATE">USER_CREATE</option>
                            <option value="USER_UPDATE">USER_UPDATE</option>
                            <option value="USER_DELETE">USER_DELETE</option>
                            <option value="USER_RESET_PASSWORD">USER_RESET_PASSWORD</option>
                            <option value="DB_CLEAR_REQUESTS">DB_CLEAR_REQUESTS</option>
                            <option value="DB_CLEAR_LOGS">DB_CLEAR_LOGS</option>
                            <option value="DB_CLEAR_SYNC_HISTORY">DB_CLEAR_SYNC_HISTORY</option>
                            <option value="DB_RESET">DB_RESET</option>
                        </select>
                    </div>

                    {/* Start Date */}
                    <div>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                            title="Start Date"
                        />
                    </div>

                    {/* End Date */}
                    <div>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
                            title="End Date"
                        />
                    </div>
                </form>

                {(search || selectedAction || selectedUser || startDate || endDate) && (
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                        <span className="text-slate-400">Filters active</span>
                        <button
                            type="button"
                            onClick={handleResetFilters}
                            className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                            Reset all filters
                        </button>
                    </div>
                )}
            </div>

            {/* Logs Table Card */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-2xs">
                                <th className="py-3.5 px-4 w-14">#</th>
                                <th className="py-3.5 px-4 w-40">Timestamp</th>
                                <th className="py-3.5 px-4 w-36">User</th>
                                <th className="py-3.5 px-4 w-48">Action</th>
                                <th className="py-3.5 px-4">Target / Entity</th>
                                <th className="py-3.5 px-4 w-28">Status</th>
                                <th className="py-3.5 px-4 w-28">IP Address</th>
                                <th className="py-3.5 px-4 text-right w-20">Details</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {loading && logs.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500">
                                        <RotateCcw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
                                        Loading audit trail...
                                    </td>
                                </tr>
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="py-12 text-center text-slate-400 dark:text-slate-500">
                                        <Logs className="w-8 h-8 mx-auto mb-2 opacity-40" />
                                        No audit log records match the current filter criteria.
                                    </td>
                                </tr>
                            ) : (
                                logs.map((item) => (
                                    <tr
                                        key={item.id}
                                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                                    >
                                        <td className="py-3.5 px-4 text-slate-400 font-mono text-2xs">{item.id}</td>
                                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-mono whitespace-nowrap">
                                            {item.timestamp}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            {item.username ? (
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                                                        {item.username}
                                                    </span>
                                                    {item.role && (
                                                        <span className="text-3xs uppercase px-1.5 py-0.2 rounded-sm bg-slate-100 dark:bg-slate-800 text-slate-500 font-mono">
                                                            {item.role}
                                                        </span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-slate-400 italic">System</span>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <span
                                                className={`inline-block px-2 py-0.5 rounded-lg text-2xs font-mono font-semibold border ${getActionBadgeColor(
                                                    item.action,
                                                )}`}
                                            >
                                                {item.action}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-mono truncate max-w-xs" title={`${item.target_type}: ${item.target_id}`}>
                                            {item.target_type && (
                                                <span className="text-slate-400 dark:text-slate-500 mr-1.5 font-sans">
                                                    {item.target_type}:
                                                </span>
                                            )}
                                            <span className="font-semibold">{item.target_id || "—"}</span>
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <span
                                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-2xs font-semibold ${item.status === "success"
                                                    ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                                                    : "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
                                                    }`}
                                            >
                                                {item.status}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-slate-400 font-mono text-2xs">
                                            {item.ip_address || "—"}
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedLog(item)}
                                                className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition cursor-pointer"
                                                title="View Full Details"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Controls */}
                <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                        Page {page} of {totalPages} ({totalLogs.toLocaleString()} total entries)
                    </span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={page <= 1 || loading}
                            onClick={() => fetchLogs(page - 1)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            disabled={page >= totalPages || loading}
                            onClick={() => fetchLogs(page + 1)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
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
                                    className={`font-semibold ${selectedLog.status === "success" ? "text-emerald-600" : "text-rose-600"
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
