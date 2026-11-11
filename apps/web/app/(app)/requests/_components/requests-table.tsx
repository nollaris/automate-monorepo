"use client";

import React, { useState, useMemo } from "react";
import type { RequestRecord } from "@/types";
import { Button } from "@/components/ui/Button";
import {
  Trash2,
  Search,
  Upload,
  RefreshCw,
  FileSpreadsheet,
  Inbox,
  ChevronLeft,
  ChevronRight,
  Server,
  Mail,
  CheckCircle2,
  Clock,
} from "lucide-react";

interface RequestsTableProps {
  records: RequestRecord[];
  selectedRefNo?: string;
  onSelectRecord?: (record: RequestRecord) => void;
  onToggleStatus: (ref_no: string) => void;
  onDeleteRecord: (ref_no: string) => void;
  onOpenUpload: () => void;
  onOpenSync?: () => void;
  onOpenView: (record: RequestRecord) => void;
  onRowClick?: (record: RequestRecord) => void;
  canEdit: boolean;
  isAdmin: boolean;
  exportUrl: string;
  page?: number;
  totalPages?: number;
  totalRecords?: number;
  onPageChange?: (page: number) => void;
  onSearchChange?: (q: string) => void;
  searchValue?: string;
  compact?: boolean;
}

export const RequestsTable: React.FC<RequestsTableProps> = ({
  records,
  selectedRefNo,
  onSelectRecord,
  onToggleStatus,
  onDeleteRecord,
  onOpenUpload,
  onOpenSync,
  onOpenView: _onOpenView,
  onRowClick,
  canEdit,
  isAdmin,
  exportUrl,
  page = 1,
  totalPages = 1,
  totalRecords,
  onPageChange,
  onSearchChange,
  searchValue = "",
  compact = false,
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
    return records.filter((r) => {
      if (statusFilter !== "all") {
        const itemStatus = r.status || "pending";
        if (itemStatus !== statusFilter) return false;
      }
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
          (r["ฝ่าย"] && r["ฝ่าย"].toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [records, search, statusFilter, onSearchChange]);

  const displayTotal =
    totalRecords !== undefined ? totalRecords : filteredRecords.length;

  return (
    <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden flex flex-col w-full shadow-xs">
      {/* Search and Action Toolbar */}
      <div className="p-3 border-b border-[#e2e2dc] dark:border-[#283244] space-y-2.5 bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        {/* Top actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Status Segmented Buttons */}
          <div className="flex items-center gap-1 bg-[#eeeee9] dark:bg-[#202735] p-0.5 rounded text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer ${
                statusFilter === "all"
                  ? "bg-white dark:bg-[#181e28] text-[#1d2330] dark:text-[#f3f4f6] font-semibold shadow-xs"
                  : "text-[#667085] dark:text-[#94a3b8] hover:text-[#1d2330]"
              }`}
            >
              All ({displayTotal})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("pending")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer ${
                statusFilter === "pending"
                  ? "bg-white dark:bg-[#181e28] text-[#d98a00] font-semibold shadow-xs"
                  : "text-[#667085] dark:text-[#94a3b8] hover:text-[#d98a00]"
              }`}
            >
              <Clock className="w-3 h-3 text-[#d98a00]" />
              <span>Pending</span>
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter("completed")}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium transition cursor-pointer ${
                statusFilter === "completed"
                  ? "bg-white dark:bg-[#181e28] text-[#1f8f5f] font-semibold shadow-xs"
                  : "text-[#667085] dark:text-[#94a3b8] hover:text-[#1f8f5f]"
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-[#1f8f5f]" />
              <span>Done</span>
            </button>
          </div>

          {/* Quick buttons */}
          <div className="flex items-center gap-1.5 ml-auto">
            {canEdit && onOpenSync && (
              <Button
                variant="outline"
                size="xs"
                onClick={onOpenSync}
                title="Sync from Portal"
              >
                <RefreshCw className="w-3 h-3 text-[#667085]" />
                <span className="hidden sm:inline">Sync</span>
              </Button>
            )}

            {canEdit && (
              <Button
                variant="secondary"
                size="xs"
                onClick={onOpenUpload}
                title="Import PDF Form"
              >
                <Upload className="w-3 h-3" />
                <span className="hidden sm:inline">Import</span>
              </Button>
            )}

            <a
              href={exportUrl}
              download
              title="Export CSV"
              className="inline-flex items-center justify-center font-medium rounded px-2 py-1 text-xs gap-1 h-7 border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] hover:bg-[#f6f6f3] text-[#1d2330] dark:text-[#f3f4f6] transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3 h-3 text-[#1f8f5f]" />
              <span className="hidden sm:inline">CSV</span>
            </a>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchInputChange(e.target.value)}
            placeholder="Search ref no, requester, employee ID..."
            className="w-full pl-8 pr-3 py-1 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea]"
          />
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#667085]" />
        </div>
      </div>

      {/* Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="px-6 py-12 text-center text-[#667085]">
          <Inbox className="w-5 h-5 mx-auto mb-2 text-[#667085]" />
          <p className="text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6]">
            No access requests found
          </p>
          <p className="text-[11px] text-[#667085] mt-0.5">
            {search ? `No matches for "${search}"` : "Queue is clear."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/80 dark:bg-[#11151c]/80 text-[#667085] dark:text-[#94a3b8] font-medium">
                <th className="px-3 py-2 whitespace-nowrap">Reference</th>
                <th className="px-3 py-2 whitespace-nowrap">Requester</th>
                <th className="px-2 py-2 whitespace-nowrap text-center">
                  Scope
                </th>
                <th className="px-2.5 py-2 whitespace-nowrap text-center">
                  Status
                </th>
                {!compact && (
                  <th className="px-3 py-2 text-right whitespace-nowrap">
                    Actions
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
              {filteredRecords.map((r, idx) => {
                const isCompleted = r.status === "completed";
                const isSelected = selectedRefNo === r["Ref No"];
                const hasAd =
                  r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
                const hasEmail =
                  r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
                const requesterName =
                  r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
                  r["ชื่อผู้ขอ (ภาษาไทย)"] ||
                  "Unknown";

                return (
                  <tr
                    key={r["Ref No"] || idx}
                    onClick={() => {
                      if (onSelectRecord) onSelectRecord(r);
                      if (onRowClick) onRowClick(r);
                    }}
                    className={`transition-colors cursor-pointer ${
                      isCompleted
                        ? "status-indicator-completed"
                        : "status-indicator-pending"
                    } ${
                      isSelected
                        ? "bg-[#2f5bea]/10 dark:bg-[#2f5bea]/20 font-medium"
                        : "hover:bg-[#f6f6f3]/80 dark:hover:bg-[#202735]/50"
                    }`}
                  >
                    {/* Reference No */}
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                        {r["Ref No"]}
                      </div>
                      {r["รหัสพนักงานผู้ขอ"] && (
                        <div className="font-mono text-[10px] text-[#667085] dark:text-[#94a3b8]">
                          #{r["รหัสพนักงานผู้ขอ"]}
                        </div>
                      )}
                    </td>

                    {/* Requester Identity */}
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="font-medium text-[#1d2330] dark:text-[#f3f4f6] truncate max-w-[140px]">
                        {requesterName}
                      </div>
                      <div className="text-[10px] text-[#667085] dark:text-[#94a3b8] truncate max-w-[140px]">
                        {r["แผนก"] || r["ฝ่าย"] || "-"}
                      </div>
                    </td>

                    {/* Scope Icons */}
                    <td className="px-2 py-2 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {hasAd && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-mono font-medium bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff] border border-[#2f5bea]/20"
                            title="AD Provisioning"
                          >
                            <Server className="w-2.5 h-2.5" />
                            AD
                          </span>
                        )}
                        {hasEmail && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[9px] font-mono font-medium bg-[#f5f0fc] dark:bg-[#261f3d] text-[#7a4fd6] dark:text-[#aa8bf5] border border-[#7a4fd6]/20"
                            title="Mailbox Provisioning"
                          >
                            <Mail className="w-2.5 h-2.5" />
                            Mail
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Status Dot */}
                    <td className="px-2.5 py-2 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isCompleted ? "bg-[#1f8f5f]" : "bg-[#d98a00]"
                          }`}
                        />
                        <span
                          className={
                            isCompleted ? "text-[#1f8f5f]" : "text-[#d98a00]"
                          }
                        >
                          {isCompleted ? "Done" : "Pending"}
                        </span>
                      </span>
                    </td>

                    {/* Actions if not in compact mode */}
                    {!compact && (
                      <td
                        className="px-3 py-2 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onToggleStatus(r["Ref No"])}
                              title={
                                isCompleted ? "Mark pending" : "Mark completed"
                              }
                              className={`p-1 rounded text-xs transition cursor-pointer ${
                                isCompleted
                                  ? "text-[#667085] hover:text-[#d98a00]"
                                  : "text-[#1f8f5f] hover:bg-[#1f8f5f]/10"
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(r["Ref No"])}
                              title="Delete request"
                              className="p-1 rounded text-[#667085] hover:text-[#dc2626] hover:bg-[#dc2626]/10 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      <div className="px-3 py-2 border-t border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between text-xs bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        <div className="text-[#667085] dark:text-[#94a3b8] text-[11px]">
          Page {page} of {totalPages}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            disabled={page <= 1}
            onClick={() => onPageChange && onPageChange(page - 1)}
          >
            <ChevronLeft className="w-3 h-3" />
          </Button>
          <Button
            variant="outline"
            size="xs"
            disabled={page >= totalPages}
            onClick={() => onPageChange && onPageChange(page + 1)}
          >
            <ChevronRight className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </div>
  );
};
