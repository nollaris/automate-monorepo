"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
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
  Wifi,
  Globe,
  Shield,
  X,
} from "lucide-react";

interface RequestsTableProps {
  records: RequestRecord[];
  selectedRefNo?: string;
  onSelectRecord?: (record: RequestRecord) => void;
  onToggleStatus: (ref_no: string) => void;
  onDeleteRecord: (ref_no: string) => void;
  onOpenUpload: () => void;
  onOpenSync?: () => void;
  onOpenView?: (record: RequestRecord) => void;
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
  statusFilter?: "all" | "pending" | "completed";
  onStatusFilterChange?: (status: "all" | "pending" | "completed") => void;
  compact?: boolean;
}

export const RequestsTable: React.FC<RequestsTableProps> = ({
  records,
  onToggleStatus,
  onDeleteRecord,
  onOpenUpload,
  onOpenSync,
  onOpenView,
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
  statusFilter: controlledStatusFilter,
  onStatusFilterChange,
}) => {
  const [internalSearch, setInternalSearch] = useState("");
  const [internalStatusFilter, setInternalStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("all");

  const search = onSearchChange !== undefined ? searchValue : internalSearch;
  const statusFilter =
    controlledStatusFilter !== undefined
      ? controlledStatusFilter
      : internalStatusFilter;

  const setStatusFilter = (nextStatus: "all" | "pending" | "completed") => {
    if (onStatusFilterChange) {
      onStatusFilterChange(nextStatus);
    } else {
      setInternalStatusFilter(nextStatus);
    }
  };

  const handleSearchInputChange = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setInternalSearch(val);
    }
  };

  const handleClearSearch = () => {
    if (onSearchChange) {
      onSearchChange("");
    } else {
      setInternalSearch("");
    }
  };

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (!onStatusFilterChange && statusFilter !== "all") {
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
          (r["ฝ่าย"] && r["ฝ่าย"].toLowerCase().includes(q)) ||
          (r["ชื่อผู้เขียน (ภาษาไทย)"] &&
            r["ชื่อผู้เขียน (ภาษาไทย)"].toLowerCase().includes(q)) ||
          (r["ชื่อผู้เขียน (ภาษาอังกฤษ)"] &&
            r["ชื่อผู้เขียน (ภาษาอังกฤษ)"].toLowerCase().includes(q)) ||
          (r["รหัสพนักงานผู้เขียน"] &&
            r["รหัสพนักงานผู้เขียน"].toLowerCase().includes(q)) ||
          (r["โรงพยาบาล"] && r["โรงพยาบาล"].toLowerCase().includes(q)) ||
          (r.hospitals &&
            r.hospitals.some(
              (h) =>
                h.name_th?.toLowerCase().includes(q) ||
                h.code?.toLowerCase().includes(q),
            ))
        );
      }
      return true;
    });
  }, [records, search, statusFilter, onSearchChange, onStatusFilterChange]);

  const displayTotal =
    totalRecords !== undefined ? totalRecords : filteredRecords.length;

  const formatDate = (isoString?: string) => {
    if (!isoString) return "-";
    try {
      return new Date(isoString).toLocaleString("en-GB", {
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

  const handleRowClickAction = (record: RequestRecord) => {
    if (onRowClick) {
      onRowClick(record);
    } else if (onOpenView) {
      onOpenView(record);
    }
  };

  return (
    <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden flex flex-col w-full shadow-xs">
      {/* Search and Action Toolbar */}
      <div className="p-3 border-b border-[#e2e2dc] dark:border-[#283244] space-y-2.5 bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Status Segmented Control */}
          <div className="flex items-center gap-1 bg-[#eeeee9] dark:bg-[#202735] p-0.5 rounded text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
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
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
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
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium transition cursor-pointer ${
                statusFilter === "completed"
                  ? "bg-white dark:bg-[#181e28] text-[#1f8f5f] font-semibold shadow-xs"
                  : "text-[#667085] dark:text-[#94a3b8] hover:text-[#1f8f5f]"
              }`}
            >
              <CheckCircle2 className="w-3 h-3 text-[#1f8f5f]" />
              <span>Done</span>
            </button>
          </div>

          {/* Quick Toolbar Action Buttons */}
          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            {canEdit && onOpenSync && (
              <Button
                variant="outline"
                size="xs"
                onClick={onOpenSync}
                title="Sync from Paolo Portal"
              >
                <RefreshCw className="w-3 h-3 text-[#667085]" />
                <span className="hidden sm:inline">Sync Portal</span>
              </Button>
            )}

            {canEdit && (
              <Button
                variant="secondary"
                size="xs"
                onClick={onOpenUpload}
                title="Import PDF Request Form"
              >
                <Upload className="w-3 h-3" />
                <span className="hidden sm:inline">Import PDF</span>
              </Button>
            )}

            <a
              href={exportUrl}
              download
              title="Export CSV"
              className="inline-flex items-center justify-center font-medium rounded px-2.5 py-1 text-xs gap-1 h-7 border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] hover:bg-[#f6f6f3] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] transition cursor-pointer"
            >
              <FileSpreadsheet className="w-3 h-3 text-[#1f8f5f]" />
              <span className="hidden sm:inline">Export CSV</span>
            </a>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchInputChange(e.target.value)}
            placeholder="Search reference no, requester name, employee ID, hospital, department..."
            className="w-full pl-8 pr-8 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea]"
          />
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[#667085]" />
          {search && (
            <button
              type="button"
              onClick={handleClearSearch}
              className="absolute right-2 top-2 text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="px-6 py-16 text-center text-[#667085]">
          <Inbox className="w-6 h-6 mx-auto mb-2 text-[#667085]" />
          <p className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
            No access requests found
          </p>
          <p className="text-[11px] text-[#667085] mt-1 max-w-sm mx-auto">
            {search
              ? `No requests matching "${search}". Try adjusting your search query.`
              : "The requests queue is currently clear."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/80 dark:bg-[#11151c]/80 text-[#667085] dark:text-[#94a3b8] font-medium select-none">
                <th className="px-3.5 py-2.5 whitespace-nowrap">Reference</th>
                <th className="px-3.5 py-2.5 whitespace-nowrap">Requester</th>
                <th className="px-3 py-2.5 whitespace-nowrap">
                  Department & Hospital
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">Scope</th>
                <th className="px-3 py-2.5 text-center whitespace-nowrap">
                  Status
                </th>
                <th className="px-3 py-2.5 whitespace-nowrap">Logged At</th>
                <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
              {filteredRecords.map((r, idx) => {
                const isCompleted = r.status === "completed";
                const hasAd =
                  r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
                const hasEmail =
                  r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
                const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";
                const hasWebApp =
                  r["External Web App"]?.trim().toUpperCase() === "Y";
                const hasVpn =
                  r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y";

                const primaryName =
                  r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
                  r["ชื่อผู้ขอ (ภาษาไทย)"] ||
                  "Unknown Requester";
                const secondaryName =
                  r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] && r["ชื่อผู้ขอ (ภาษาไทย)"]
                    ? r["ชื่อผู้ขอ (ภาษาไทย)"]
                    : null;

                const deptInfo = r["แผนก"] || r["ฝ่าย"] || r["สังกัด"] || "-";
                const hospitalsList =
                  r.hospitals && r.hospitals.length > 0
                    ? r.hospitals
                        .map((h) => h.name_th || h.code)
                        .filter(Boolean)
                    : r["โรงพยาบาล"]
                      ? r["โรงพยาบาล"]
                          .split(",")
                          .map((h) => h.trim())
                          .filter(Boolean)
                      : [];

                return (
                  <tr
                    key={r["Ref No"] || idx}
                    onClick={() => handleRowClickAction(r)}
                    className={`transition-colors cursor-pointer ${
                      isCompleted
                        ? "status-indicator-completed"
                        : "status-indicator-pending"
                    } hover:bg-[#f6f6f3]/80 dark:hover:bg-[#202735]/50`}
                  >
                    {/* Reference & Employee ID */}
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                          {r["Ref No"]}
                        </span>
                        {r["ประเภทการขอ"] && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244]">
                            {r["ประเภทการขอ"]}
                          </span>
                        )}
                      </div>
                      {r["รหัสพนักงานผู้ขอ"] && (
                        <div className="font-mono text-[10px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
                          ID: #{r["รหัสพนักงานผู้ขอ"]}
                        </div>
                      )}
                    </td>

                    {/* Requester Identity */}
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                          {primaryName}
                        </span>
                        {(r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                          r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]) && (
                          <span
                            title={`Submitted by: ${
                              r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                              r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]
                            }${
                              r["รหัสพนักงานผู้เขียน"]
                                ? ` (#${r["รหัสพนักงานผู้เขียน"]})`
                                : ""
                            }`}
                            className="px-1.5 py-0.2 rounded text-[10px] bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244]"
                          >
                            ขอแทน
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
                        {secondaryName && <span>{secondaryName}</span>}
                        {secondaryName && r["ตำแหน่ง"] && <span>•</span>}
                        {r["ตำแหน่ง"] && <span>{r["ตำแหน่ง"]}</span>}
                      </div>
                    </td>

                    {/* Department & Hospital */}
                    <td className="px-3 py-2.5">
                      <div className="text-[#1d2330] dark:text-[#f3f4f6] font-medium truncate max-w-[220px]">
                        {deptInfo}
                      </div>
                      {hospitalsList.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 mt-0.5 max-w-[240px]">
                          {hospitalsList.map((hosp, hIdx) => (
                            <span
                              key={`${hosp}-${hIdx}`}
                              className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244] whitespace-nowrap"
                            >
                              {hosp}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>

                    {/* Provisioning Scope Badges */}
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1">
                        {hasAd && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff] border border-[#2f5bea]/20"
                            title="Active Directory Domain Account"
                          >
                            <Server className="w-3 h-3" />
                            AD
                          </span>
                        )}
                        {hasEmail && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#f5f0fc] dark:bg-[#261f3d] text-[#7a4fd6] dark:text-[#aa8bf5] border border-[#7a4fd6]/20"
                            title="Exchange Online / O365 Mailbox"
                          >
                            <Mail className="w-3 h-3" />
                            Mailbox
                          </span>
                        )}
                        {hasInternet && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244]"
                            title="Internet Access"
                          >
                            <Wifi className="w-2.5 h-2.5" />
                            Net
                          </span>
                        )}
                        {hasWebApp && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244]"
                            title="External Web App"
                          >
                            <Globe className="w-2.5 h-2.5" />
                            Web
                          </span>
                        )}
                        {hasVpn && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244]"
                            title="Radiology VPN"
                          >
                            <Shield className="w-2.5 h-2.5" />
                            VPN
                          </span>
                        )}
                        {!hasAd &&
                          !hasEmail &&
                          !hasInternet &&
                          !hasWebApp &&
                          !hasVpn && (
                            <span className="text-[#667085] text-[10px]">
                              -
                            </span>
                          )}
                      </div>
                    </td>

                    {/* Status Dot */}
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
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
                          {isCompleted ? "Provisioned" : "Pending"}
                        </span>
                      </span>
                      {isCompleted && r.completed_by_username && (
                        <div className="font-mono text-[10px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
                          by {r.completed_by_username}
                        </div>
                      )}
                    </td>

                    {/* Created Date */}
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#667085] dark:text-[#94a3b8] whitespace-nowrap">
                      {formatDate(r.created_at)}
                    </td>

                    {/* Actions Column */}
                    <td
                      className="px-3.5 py-2.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onToggleStatus(r["Ref No"])}
                            title={
                              isCompleted ? "Mark pending" : "Mark completed"
                            }
                            aria-label={
                              isCompleted ? "Mark pending" : "Mark completed"
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea]/40 ${
                              isCompleted
                                ? "border-[#e2e2dc] dark:border-[#283244] bg-transparent text-[#667085] dark:text-[#94a3b8] hover:text-[#d98a00] hover:border-[#d98a00]/40 hover:bg-[#d98a00]/5"
                                : "border-[#1f8f5f]/30 bg-[#1f8f5f]/8 text-[#1f8f5f] dark:text-[#38c187] hover:bg-[#1f8f5f]/15"
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{isCompleted ? "Reopen" : "Complete"}</span>
                          </button>
                        )}

                        <Link
                          href={`/requests/${encodeURIComponent(r["Ref No"])}/view`}
                          title="Open provisioning workspace"
                          className="inline-flex items-center px-2.5 py-1 rounded text-[11px] font-medium bg-[#2f5bea] hover:bg-[#244bc5] text-white transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea]/40"
                        >
                          Open
                        </Link>

                        {isAdmin && (
                          <>
                            <span
                              aria-hidden="true"
                              className="w-px h-4 bg-[#e2e2dc] dark:bg-[#283244] mx-0.5"
                            />
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(r["Ref No"])}
                              title="Delete request"
                              aria-label="Delete request"
                              className="p-1.5 rounded text-[#667085] hover:text-[#dc2626] hover:bg-[#dc2626]/10 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#dc2626]/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      <div className="px-3.5 py-2.5 border-t border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between text-xs bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        <div className="text-[#667085] dark:text-[#94a3b8] text-[11px] font-mono">
          Showing {filteredRecords.length} items (Page {page} of {totalPages})
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            disabled={page <= 1}
            onClick={() => onPageChange && onPageChange(page - 1)}
            title="Previous page"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </Button>
          <span className="font-mono text-xs px-2 text-[#1d2330] dark:text-[#f3f4f6]">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="xs"
            disabled={page >= totalPages}
            onClick={() => onPageChange && onPageChange(page + 1)}
            title="Next page"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
