"use client";

import React, { useState, useMemo } from "react";
import type { RequestRecord } from "@/types";
import { Button } from "./ui/Button";
import {
  Check,
  Trash2,
  Search,
  Upload,
  RefreshCw,
  FileSpreadsheet,
  FolderOpen,
  Eye,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface RequestsTableProps {
  records: RequestRecord[];
  onToggleStatus: (ref_no: string) => void;
  onDeleteRecord: (ref_no: string) => void;
  onClearAll: () => void;
  onOpenUpload: () => void;
  onOpenSync?: () => void;
  onOpenView: (record: RequestRecord) => void;
  onOpenAdScript?: (record: RequestRecord) => void;
  canEdit: boolean;
  isAdmin: boolean;
  exportUrl: string;
  // Server-side pagination
  page?: number;
  totalPages?: number;
  totalRecords?: number;
  limit?: number;
  onPageChange?: (page: number) => void;
  onSearchChange?: (q: string) => void;
  searchValue?: string;
}

export const RequestsTable: React.FC<RequestsTableProps> = ({
  records,
  onDeleteRecord,
  onClearAll,
  onOpenUpload,
  onOpenSync,
  onOpenView,
  onOpenAdScript: _onOpenAdScript,
  canEdit,
  isAdmin,
  exportUrl,
  page = 1,
  totalPages = 1,
  totalRecords,
  onPageChange,
  onSearchChange,
  searchValue = "",
}) => {
  const [internalSearch, setInternalSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");

  const search = onSearchChange !== undefined ? searchValue : internalSearch;

  const handleSearchInputChange = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setInternalSearch(val);
    }
  };

  const filteredRecords = useMemo(() => {
    // If onSearchChange is used, server already filters `search`
    return records.filter((r) => {
      // Status filter
      if (statusFilter !== "all") {
        const itemStatus = r.status || "pending";
        if (itemStatus !== statusFilter) return false;
      }
      // If server-side search is not wired, filter locally
      if (!onSearchChange && search.trim()) {
        const q = search.toLowerCase();
        return (
          (r["Ref No"] && r["Ref No"].toLowerCase().includes(q)) ||
          (r["ชื่อผู้ขอ (ภาษาไทย)"] &&
            r["ชื่อผู้ขอ (ภาษาไทย)"].toLowerCase().includes(q)) ||
          (r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] &&
            r["ชื่อผู้ขอ (ภาษาอังกฤษ)"].toLowerCase().includes(q)) ||
          (r["รหัสพนักงานผู้ขอ"] &&
            r["รหัสพนักงานผู้ขอ"].toLowerCase().includes(q)) ||
          (r["แผนก"] && r["แผนก"].toLowerCase().includes(q)) ||
          (r["ฝ่าย"] && r["ฝ่าย"].toLowerCase().includes(q)) ||
          (r["สังกัด"] && r["สังกัด"].toLowerCase().includes(q)) ||
          (r["โรงพยาบาล"] && r["โรงพยาบาล"].toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [records, search, statusFilter, onSearchChange]);

  const displayTotal =
    totalRecords !== undefined ? totalRecords : filteredRecords.length;

  const formatDate = (isoString?: string) => {
    if (!isoString) return "-";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("th-TH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  const renderServiceBadge = (val?: string) => {
    const isGranted = val && val.trim().toUpperCase() === "Y";
    if (!isGranted)
      return (
        <span className="text-slate-300 dark:text-slate-600 font-mono text-xs">
          -
        </span>
      );
    return (
      <span
        className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-bold text-xs shadow-2xs"
        title="Active"
      >
        <Check className="w-3 h-3" />
      </span>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col w-full">
      {/* Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-4">
        {/* Top row: Title, Counts, View Mode Switcher */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              All Requests
            </h2>
            <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold px-2.5 py-0.5 rounded-full border border-slate-200/60 dark:border-slate-700">
              {displayTotal} items
            </span>
          </div>
        </div>

        {/* Bottom row: Filters, Search Bar, Actions */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Status Quick Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100/70 dark:bg-slate-800/70 p-1 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300">
              <button
                type="button"
                onClick={() => setStatusFilter("all")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer text-xs min-h-8 ${
                  statusFilter === "all"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("pending")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer text-xs min-h-8 ${
                  statusFilter === "pending"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter("completed")}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer text-xs min-h-[32px] ${
                  statusFilter === "completed"
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold shadow-2xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                Completed
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs text-rose-500 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:underline inline-flex items-center gap-1 cursor-pointer min-h-[32px] px-2"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear Database
              </button>
            )}
          </div>

          {/* Search Bar & Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                placeholder="Search Ref No, name, department..."
                className="w-full pl-9 pr-4 py-2 text-base sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition shadow-2xs min-h-[40px]"
              />
              <Search className="w-3.5 h-3.5 absolute left-3.5 top-3.5 text-slate-400 dark:text-slate-500" />
            </div>

            <div className="flex items-center gap-2">
              {/* Sync from Paolo Portal Button */}
              {canEdit && onOpenSync && (
                <Button
                  variant="outline"
                  size="md"
                  onClick={onOpenSync}
                  className="flex-1 sm:flex-none justify-center border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-400 dark:hover:bg-emerald-950/30 gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync ข้อมูล</span>
                </Button>
              )}

              {/* Import PDF Button */}
              {canEdit && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={onOpenUpload}
                  className="flex-1 sm:flex-none justify-center"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import PDF</span>
                </Button>
              )}

              {/* Export CSV Button */}
              <a
                href={exportUrl}
                download
                className="flex-1 sm:flex-none inline-flex items-center justify-center font-semibold rounded-xl px-4 py-2 text-xs sm:text-sm gap-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 shadow-2xs transition active:scale-[0.98] cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Export CSV</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-400 dark:text-slate-500 text-lg">
            <FolderOpen className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-600 dark:text-slate-300">
            No requests found
          </p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            {search
              ? `No results matching "${search}"`
              : "No access requests in the system"}
          </p>
        </div>
      ) : (
        <>
          {/* Responsive Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 text-slate-400 dark:text-slate-500 font-semibold">
                  <th className="px-4 py-3.5 text-center w-12">#</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Ref No</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">
                    Request Type
                  </th>
                  <th className="px-4 py-3.5 whitespace-nowrap">
                    Requester Name
                  </th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">
                    AD
                  </th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">
                    Email
                  </th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">
                    Web App
                  </th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">
                    Internet
                  </th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">
                    VPN
                  </th>
                  <th className="px-4 py-3.5 text-center whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-4 py-3.5 text-center whitespace-nowrap">
                    Create at
                  </th>
                  <th className="px-4 py-3.5 text-center whitespace-nowrap">
                    Update at
                  </th>
                  <th className="px-4 py-3.5 text-center whitespace-nowrap">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((r, idx) => {
                  const isCompleted = r.status === "completed";
                  const itemIndex = (page - 1) * 20 + idx + 1;
                  return (
                    <tr
                      key={r["Ref No"] || idx}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors duration-150"
                    >
                      <td className="px-4 py-3.5 text-center text-slate-400 dark:text-slate-500 font-mono text-xs">
                        {itemIndex}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenView(r)}
                          className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline cursor-pointer"
                        >
                          {r["Ref No"]}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium">
                          {r["ประเภทการขอ"] || "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                        {r["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {renderServiceBadge(r["Domain Phyathai (AD)"])}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {renderServiceBadge(r["E-mail (มีค่าใช้จ่าย)"])}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {renderServiceBadge(r["External Web App"])}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {renderServiceBadge(r["Internet"])}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {renderServiceBadge(r["VPN (เฉพาะรังสีแพทย์)"])}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            isCompleted
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-amber-600 dark:text-amber-400"
                          }`}
                        >
                          {isCompleted ? "Completed" : "Pending"}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-center text-xs">
                        {formatDate(r.created_at)}
                      </td>
                      <td className="px-3 py-3.5 text-center text-xs">
                        {formatDate(r.updated_at)}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenView(r)}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium text-xs transition cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(r["Ref No"])}
                              title="Delete request"
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 transition cursor-pointer font-medium text-xs flex items-center gap-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Toolbar */}
          {totalPages > 1 && onPageChange && (
            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-800/20 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-medium">
                Page {page} of {totalPages} ({displayTotal} items)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => onPageChange(page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 font-medium transition cursor-pointer flex items-center gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => onPageChange(page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 font-medium transition cursor-pointer flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

