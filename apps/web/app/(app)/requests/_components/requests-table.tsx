"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import type {
  RequestHospitalFilterOption,
  RequestScopeFilterOption,
} from "@/lib/api";
import { Button } from "@/components/ui/Button";
import {
  Trash2,
  Search,
  Upload,
  FileSpreadsheet,
  Inbox,
  ChevronLeft,
  ChevronRight,
  Server,
  Mail,
  Wifi,
  Globe,
  Shield,
  X,
  MoreVertical,
  ExternalLink,
} from "lucide-react";

export type ScopeFilterValue =
  | "all"
  | "ad"
  | "email"
  | "internet"
  | "webapp"
  | "vpn";

interface RequestsTableProps {
  records: RequestRecord[];
  selectedRefNo?: string;
  onSelectRecord?: (record: RequestRecord) => void;
  onToggleStatus: (ref_no: string) => void;
  onRequestStatusChange?: (record: RequestRecord) => void;
  onDeleteRecord: (ref_no: string) => void;
  onOpenUpload: () => void;
  onOpenView?: (record: RequestRecord) => void;
  onRowClick?: (record: RequestRecord) => void;
  getViewHref?: (refNo: string) => string;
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
  scopeFilter?: ScopeFilterValue;
  onScopeFilterChange?: (scope: ScopeFilterValue) => void;
  hospitalFilter?: string;
  onHospitalFilterChange?: (hospital: string) => void;
  hospitalOptions?: RequestHospitalFilterOption[];
  scopeOptions?: RequestScopeFilterOption[];
  compact?: boolean;
}

export const RequestsTable: React.FC<RequestsTableProps> = ({
  records,
  onToggleStatus,
  onRequestStatusChange,
  onDeleteRecord,
  onOpenUpload,
  onOpenView,
  onRowClick,
  getViewHref,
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
  scopeFilter: controlledScopeFilter,
  onScopeFilterChange,
  hospitalFilter: controlledHospitalFilter,
  onHospitalFilterChange,
  hospitalOptions: apiHospitalOptions,
  scopeOptions: apiScopeOptions,
}) => {
  const [internalSearch, setInternalSearch] = useState("");
  const [internalStatusFilter, setInternalStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("pending");
  const [internalScopeFilter, setInternalScopeFilter] =
    useState<ScopeFilterValue>("all");
  const [internalHospitalFilter, setInternalHospitalFilter] = useState("all");
  const [openMenuRefNo, setOpenMenuRefNo] = useState<string | null>(null);
  const openMenuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuRefNo) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        openMenuContainerRef.current &&
        !openMenuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuRefNo(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenuRefNo(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuRefNo]);

  const search = onSearchChange !== undefined ? searchValue : internalSearch;
  const statusFilter =
    controlledStatusFilter !== undefined
      ? controlledStatusFilter
      : internalStatusFilter;
  const scopeFilter =
    controlledScopeFilter !== undefined
      ? controlledScopeFilter
      : internalScopeFilter;
  const hospitalFilter =
    controlledHospitalFilter !== undefined
      ? controlledHospitalFilter
      : internalHospitalFilter;

  const setStatusFilter = (nextStatus: "all" | "pending" | "completed") => {
    if (onStatusFilterChange) {
      onStatusFilterChange(nextStatus);
    } else {
      setInternalStatusFilter(nextStatus);
    }
  };

  const setScopeFilter = (nextScope: ScopeFilterValue) => {
    if (onScopeFilterChange) {
      onScopeFilterChange(nextScope);
    } else {
      setInternalScopeFilter(nextScope);
    }
  };

  const setHospitalFilter = (nextHospital: string) => {
    if (onHospitalFilterChange) {
      onHospitalFilterChange(nextHospital);
    } else {
      setInternalHospitalFilter(nextHospital);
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

const HOSPITAL_CODE_TO_NAME: Record<string, string> = {
  PPG: "โรงพยาบาลพญาไท พหลโยธิน",
  PT1: "โรงพยาบาลพญาไท 1",
  PT2: "โรงพยาบาลพญาไท 2",
  PT3: "โรงพยาบาลพญาไท 3",
  PTN: "โรงพยาบาลพญาไท นวมินทร์",
  PTS: "โรงพยาบาลพญาไท ศรีราชา",
  PTW: "โรงพยาบาลพญาไท บ่อวิน",
  PTP: "โรงพยาบาลเปาโล พหลโยธิน",
  PLK: "โรงพยาบาลเปาโล เกษตร",
  PLS: "โรงพยาบาลเปาโล สมุทรปราการ",
  PLR: "โรงพยาบาลเปาโล รังสิต",
  PLC: "โรงพยาบาลเปาโล โชคชัย 4",
  PLD: "โรงพยาบาลเปาโล พระประแดง",
};

const HOSPITAL_NAME_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(HOSPITAL_CODE_TO_NAME).map(([code, name]) => [name, code]),
);

const getRecordHospitalEntries = (
  r: RequestRecord,
): { code: string; label: string }[] => {
  if (r.hospitals && r.hospitals.length > 0) {
    return r.hospitals
      .filter((h) => Boolean(h.code || h.name_th))
      .map((h) => ({
        code: h.code || HOSPITAL_NAME_TO_CODE[h.name_th] || h.name_th,
        label: h.name_th || h.code,
      }));
  }
  if (r["โรงพยาบาล"]) {
    return r["โรงพยาบาล"]
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)
      .map((name) => ({
        code: HOSPITAL_NAME_TO_CODE[name] || name,
        label: name,
      }));
  }
  return [];
};

const ACCOUNT_CODE_TO_SCOPE: Record<string, ScopeFilterValue> = {
  AD: "ad",
  EMAIL: "email",
  INTERNET: "internet",
  EXT_WEB_APP: "webapp",
  VPN: "vpn",
};

const DEFAULT_SCOPE_OPTIONS: { value: ScopeFilterValue; label: string }[] = [
  { value: "ad", label: "Scope: AD" },
  { value: "email", label: "Scope: Mailbox" },
  { value: "internet", label: "Scope: Internet" },
  { value: "webapp", label: "Scope: Web App" },
  { value: "vpn", label: "Scope: VPN" },
];

const SCOPE_SHORT_LABELS: Record<ScopeFilterValue, string> = {
  all: "All",
  ad: "AD",
  email: "Mailbox",
  internet: "Internet",
  webapp: "Web App",
  vpn: "VPN",
};

  const scopeOptions = useMemo(() => {
    if (!apiScopeOptions || apiScopeOptions.length === 0) {
      return DEFAULT_SCOPE_OPTIONS;
    }
    const mapped: { value: ScopeFilterValue; label: string }[] = [];
    apiScopeOptions.forEach((item) => {
      const value = ACCOUNT_CODE_TO_SCOPE[item.code.toUpperCase()];
      if (value && !mapped.some((m) => m.value === value)) {
        mapped.push({
          value,
          label: `Scope: ${SCOPE_SHORT_LABELS[value] || item.name_th}`,
        });
      }
    });
    return mapped.length > 0 ? mapped : DEFAULT_SCOPE_OPTIONS;
  }, [apiScopeOptions]);

  const hospitalOptions = useMemo(() => {
    const map = new Map<string, string>(
      apiHospitalOptions && apiHospitalOptions.length > 0
        ? apiHospitalOptions.map((h) => [h.code, h.name_th || h.code])
        : Object.entries(HOSPITAL_CODE_TO_NAME),
    );
    records.forEach((r) => {
      getRecordHospitalEntries(r).forEach((h) => {
        if (!map.has(h.code)) {
          map.set(h.code, h.label);
        }
      });
    });
    if (hospitalFilter !== "all" && !map.has(hospitalFilter)) {
      map.set(
        hospitalFilter,
        HOSPITAL_CODE_TO_NAME[hospitalFilter] || hospitalFilter,
      );
    }
    return Array.from(map.entries())
      .map(([code, name]) => ({
        code,
        label: name !== code ? `${name} (${code})` : name,
        sortKey: name,
      }))
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey, "th"));
  }, [apiHospitalOptions, records, hospitalFilter]);

  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (!onStatusFilterChange && statusFilter !== "all") {
        const itemStatus = r.status || "pending";
        if (itemStatus !== statusFilter) return false;
      }

      if (!onScopeFilterChange && scopeFilter !== "all") {
        const hasAd = r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
        const hasEmail =
          r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
        const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";
        const hasWebApp =
          r["External Web App"]?.trim().toUpperCase() === "Y";
        const hasVpn =
          r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y";

        if (scopeFilter === "ad" && !hasAd) return false;
        if (scopeFilter === "email" && !hasEmail) return false;
        if (scopeFilter === "internet" && !hasInternet) return false;
        if (scopeFilter === "webapp" && !hasWebApp) return false;
        if (scopeFilter === "vpn" && !hasVpn) return false;
      }

      if (!onHospitalFilterChange && hospitalFilter !== "all") {
        const hospEntries = getRecordHospitalEntries(r);
        if (!hospEntries.some((h) => h.code === hospitalFilter)) return false;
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
  }, [
    records,
    search,
    statusFilter,
    scopeFilter,
    hospitalFilter,
    onSearchChange,
    onStatusFilterChange,
    onScopeFilterChange,
    onHospitalFilterChange,
  ]);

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

  const hasActiveFilters =
    scopeFilter !== "all" || hospitalFilter !== "all" || Boolean(search);

  return (
    <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden flex flex-col w-full shadow-xs">
      {/* Search, Filters & Action Toolbar (Single Row) */}
      <div className="p-3 border-b border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          {/* Left: Search & Dropdown Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2 flex-1 min-w-0">
            {/* Search Bar */}
            <div className="relative w-full lg:w-72 shrink-0">
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearchInputChange(e.target.value)}
                placeholder="Search ref, name, ID, hospital..."
                className="w-full pl-8 pr-8 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea]"
              />
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-[#667085]" />
              {search && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1.5 text-[#667085] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Dropdown Filters: Scope, Hospital, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                aria-label="Filter by scope"
                value={scopeFilter}
                onChange={(e) =>
                  setScopeFilter(e.target.value as ScopeFilterValue)
                }
                className="px-2.5 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea] cursor-pointer"
              >
                <option value="all">Scope: All</option>
                {scopeOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by hospital"
                value={hospitalFilter}
                onChange={(e) => setHospitalFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea] cursor-pointer max-w-full sm:max-w-[180px]"
              >
                <option value="all">โรงพยาบาล: ทั้งหมด</option>
                {hospitalOptions.map((hosp) => (
                  <option key={hosp.code} value={hosp.code}>
                    {hosp.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as "all" | "pending" | "completed",
                  )
                }
                className="px-2.5 py-1.5 text-xs rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea] focus:border-[#2f5bea] cursor-pointer"
              >
                <option value="all">สถานะ: ทั้งหมด</option>
                <option value="pending">สถานะ: Pending</option>
                <option value="completed">สถานะ: Provisioned</option>
              </select>
            </div>
          </div>

          {/* Right: Import & Export Buttons */}
          <div className="flex items-center gap-1.5 shrink-0 self-end xl:self-auto">
            {canEdit && (
              <Button
                variant="secondary"
                size="xs"
                onClick={onOpenUpload}
                title="Import PDF Request Form"
              >
                <Upload className="w-3 h-3" />
                <span>Import PDF</span>
              </Button>
            )}

            <a
              href={exportUrl}
              download
              title="Export CSV"
              className="inline-flex items-center justify-center font-medium rounded px-2.5 py-1 text-xs gap-1 h-7 border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] hover:bg-[#f6f6f3] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea]"
            >
              <FileSpreadsheet className="w-3 h-3 text-[#1f8f5f]" />
              <span>Export CSV</span>
            </a>
          </div>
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
            {hasActiveFilters
              ? "No requests match the current search or filter criteria."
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
                <th className="px-3 py-2.5 whitespace-nowrap">Department</th>
                <th className="px-3 py-2.5 whitespace-nowrap">Hospital</th>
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

                    {/* Department */}
                    <td className="px-3 py-2.5">
                      <div className="text-[#1d2330] dark:text-[#f3f4f6] font-medium truncate max-w-[200px]">
                        {deptInfo}
                      </div>
                    </td>

                    {/* Hospital */}
                    <td className="px-3 py-2.5">
                      {hospitalsList.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
                          {hospitalsList.map((hosp, hIdx) => (
                            <span
                              key={`${hosp}-${hIdx}`}
                              className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] border border-[#e2e2dc] dark:border-[#283244] whitespace-nowrap"
                            >
                              {hosp}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[#667085] text-[11px]">-</span>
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

                    {/* Status Interactive Button */}
                    <td
                      className="px-3 py-2.5 text-center whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestStatusChange
                              ? onRequestStatusChange(r)
                              : onToggleStatus(r["Ref No"])
                          }
                          title={
                            isCompleted
                              ? "Click to reopen as Pending"
                              : "Click to mark as Provisioned"
                          }
                          aria-label={
                            isCompleted
                              ? `Status Provisioned for ${r["Ref No"]}, click to reopen`
                              : `Status Pending for ${r["Ref No"]}, click to confirm completion`
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea] ${
                            isCompleted
                              ? "border-[#1f8f5f]/30 bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f] hover:bg-[#1f8f5f]/15"
                              : "border-[#d98a00]/40 bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] hover:bg-[#d98a00]/15"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCompleted ? "bg-[#1f8f5f]" : "bg-[#d98a00]"
                            }`}
                          />
                          <span>{isCompleted ? "Provisioned" : "Pending"}</span>
                        </button>
                      ) : (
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
                      )}
                    </td>

                    {/* Created Date */}
                    <td className="px-3 py-2.5 font-mono text-[11px] text-[#667085] dark:text-[#94a3b8] whitespace-nowrap">
                      {formatDate(r.created_at)}
                    </td>

                    {/* Actions 3-Dot Dropdown */}
                    <td
                      className="px-3.5 py-2.5 text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div
                        className="relative inline-block text-left"
                        ref={
                          openMenuRefNo === r["Ref No"]
                            ? openMenuContainerRef
                            : undefined
                        }
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuRefNo((prev) =>
                              prev === r["Ref No"] ? null : r["Ref No"],
                            )
                          }
                          aria-haspopup="menu"
                          aria-expanded={openMenuRefNo === r["Ref No"]}
                          aria-label={`Actions for ${r["Ref No"]}`}
                          title="Actions"
                          className="p-1.5 rounded text-[#667085] dark:text-[#94a3b8] hover:text-[#1d2330] dark:hover:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea]"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {openMenuRefNo === r["Ref No"] && (
                          <div
                            role="menu"
                            aria-label={`Row actions for ${r["Ref No"]}`}
                            className={`absolute right-0 z-30 w-44 rounded-md border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#181e28] shadow-md py-1 ${
                              filteredRecords.length > 3 &&
                              idx >= filteredRecords.length - 2
                                ? "bottom-full mb-1"
                                : "top-full mt-1"
                            }`}
                          >
                            <Link
                              href={
                                getViewHref
                                  ? getViewHref(r["Ref No"])
                                  : `/requests/${encodeURIComponent(r["Ref No"])}/view`
                              }
                              role="menuitem"
                              onClick={() => setOpenMenuRefNo(null)}
                              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] hover:bg-[#f6f6f3] dark:hover:bg-[#202735] transition cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-[#2f5bea]" />
                              <span>Open workspace</span>
                            </Link>

                            {isAdmin && (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuRefNo(null);
                                  onDeleteRecord(r["Ref No"]);
                                }}
                                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#dc2626] hover:bg-[#dc2626]/10 transition cursor-pointer text-left"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Delete request</span>
                              </button>
                            )}
                          </div>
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
          Showing {filteredRecords.length} of{" "}
          {totalRecords ?? filteredRecords.length} items (Page {page} of{" "}
          {totalPages})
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
