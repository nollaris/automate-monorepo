"use client";

import React, { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import type {
  RequestAssigneeFilterOption,
  RequestHospitalFilterOption,
} from "@/lib/api";
import { formatThaiDateTime } from "@/lib/date";
import { Button } from "@repo/ui/components/button";
import { Badge } from "@repo/ui/components/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  DataTable,
  type ColumnDef,
} from "@repo/ui/components/data-table";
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
  UserCheck,
} from "lucide-react";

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
  hospitalFilter?: string;
  onHospitalFilterChange?: (hospital: string) => void;
  hospitalOptions?: RequestHospitalFilterOption[];
  assigneeFilter?: string;
  onAssigneeFilterChange?: (assignee: string) => void;
  assigneeOptions?: RequestAssigneeFilterOption[];
  isOperator?: boolean;
  onAutoAssign?: () => void;
  isAutoAssigning?: boolean;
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
  hospitalFilter: controlledHospitalFilter,
  onHospitalFilterChange,
  hospitalOptions: apiHospitalOptions,
  assigneeFilter = "all",
  onAssigneeFilterChange,
  assigneeOptions = [],
  isOperator = false,
  onAutoAssign,
  isAutoAssigning = false,
}) => {
  const [internalSearch, setInternalSearch] = useState("");
  const [internalStatusFilter, setInternalStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("pending");
  const [internalHospitalFilter, setInternalHospitalFilter] = useState("all");

  const search = onSearchChange !== undefined ? searchValue : internalSearch;
  const statusFilter =
    controlledStatusFilter !== undefined
      ? controlledStatusFilter
      : internalStatusFilter;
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
    PPG: "เครือโรงพยาบาลพญาไท และเปาโล",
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
    hospitalFilter,
    onSearchChange,
    onStatusFilterChange,
    onHospitalFilterChange,
  ]);

  const formatDate = (isoString?: string) => formatThaiDateTime(isoString);

  const handleRowClickAction = useCallback(
    (record: RequestRecord) => {
      if (onRowClick) {
        onRowClick(record);
      } else if (onOpenView) {
        onOpenView(record);
      }
    },
    [onRowClick, onOpenView],
  );

  const columns = useMemo<ColumnDef<RequestRecord>[]>(
    () => [
      {
        accessorKey: "Ref No",
        header: "Request No.",
        cell: ({ row }) => (
          <span className="font-mono font-semibold text-foreground whitespace-nowrap">
            {row.original["Ref No"]}
          </span>
        ),
      },
      {
        accessorKey: "ประเภทการขอ",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="neutral" className="px-1.5 py-0 text-[10px] whitespace-nowrap">
            {row.original["ประเภทการขอ"]}
          </Badge>
        ),
      },
      {
        id: "requester",
        accessorFn: (row) =>
          row["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
          row["ชื่อผู้ขอ (ภาษาไทย)"] ||
          "Unknown Requester",
        header: "Requester",
        cell: ({ row }) => {
          const r = row.original;
          const primaryName =
            r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
            r["ชื่อผู้ขอ (ภาษาไทย)"] ||
            "Unknown Requester";
          const secondaryName =
            r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] && r["ชื่อผู้ขอ (ภาษาไทย)"]
              ? r["ชื่อผู้ขอ (ภาษาไทย)"]
              : null;
          return (
            <div className="whitespace-nowrap">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">
                  {primaryName}
                </span>
                {(r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                  r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]) && (
                  <Badge
                    variant="neutral"
                    title={`Submitted by: ${
                      r["ชื่อผู้เขียน (ภาษาไทย)"] ||
                      r["ชื่อผู้เขียน (ภาษาอังกฤษ)"]
                    }${
                      r["รหัสพนักงานผู้เขียน"]
                        ? ` (#${r["รหัสพนักงานผู้เขียน"]})`
                        : ""
                    }`}
                    className="px-1.5 py-0 text-[10px]"
                  >
                    ขอแทน
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                {secondaryName && <span>{secondaryName}</span>}
                {secondaryName && r["ตำแหน่ง"] && <span>•</span>}
                {r["ตำแหน่ง"] && <span>{r["ตำแหน่ง"]}</span>}
              </div>
            </div>
          );
        },
      },
      {
        id: "hospital",
        enableSorting: false,
        header: "Hospital",
        cell: ({ row }) => {
          const r = row.original;
          const hospitalsList =
            r.hospitals && r.hospitals.length > 0
              ? r.hospitals.map((h) => h.name_th || h.code).filter(Boolean)
              : r["โรงพยาบาล"]
                ? r["โรงพยาบาล"]
                    .split(",")
                    .map((h) => h.trim())
                    .filter(Boolean)
                : [];
          return hospitalsList.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1 max-w-[220px]">
              {hospitalsList.map((hosp, hIdx) => (
                <Badge
                  key={`${hosp}-${hIdx}`}
                  variant="neutral"
                  className="px-1.5 py-0 text-[10px] whitespace-nowrap"
                >
                  {hosp}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-muted-foreground text-[11px]">-</span>
          );
        },
      },
      {
        id: "scope",
        enableSorting: false,
        header: "Scope",
        cell: ({ row }) => {
          const r = row.original;
          const hasAd = r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
          const hasEmail =
            r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
          const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";
          const hasWebApp =
            r["External Web App"]?.trim().toUpperCase() === "Y";
          const hasVpn =
            r["VPN (เฉพาะรังสีแพทย์)"]?.trim().toUpperCase() === "Y";

          return (
            <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
              {hasAd && (
                <Badge
                  variant="cobalt"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Active Directory Domain Account"
                  icon={<Server className="w-3 h-3" />}
                >
                  AD
                </Badge>
              )}
              {hasEmail && (
                <Badge
                  variant="violet"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Exchange Online / O365 Mailbox"
                  icon={<Mail className="w-3 h-3" />}
                >
                  Mailbox
                </Badge>
              )}
              {hasInternet && (
                <Badge
                  variant="neutral"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Internet Access"
                  icon={<Wifi className="w-2.5 h-2.5" />}
                >
                  Net
                </Badge>
              )}
              {hasWebApp && (
                <Badge
                  variant="neutral"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="External Web App"
                  icon={<Globe className="w-2.5 h-2.5" />}
                >
                  Web
                </Badge>
              )}
              {hasVpn && (
                <Badge
                  variant="neutral"
                  className="px-1.5 py-0.5 text-[10px] font-mono"
                  title="Radiology VPN"
                  icon={<Shield className="w-2.5 h-2.5" />}
                >
                  VPN
                </Badge>
              )}
              {!hasAd && !hasEmail && !hasInternet && !hasWebApp && !hasVpn && (
                <span className="text-muted-foreground text-[10px]">-</span>
              )}
            </div>
          );
        },
      },
      {
        id: "assignees",
        header: "Assignees",
        cell: ({ row }) => {
          const assignees = row.original.assignees || [];
          if (assignees.length === 0) {
            return (
              <span className="text-[11px] text-muted-foreground">
                Unassigned
              </span>
            );
          }
          return (
            <div className="flex flex-wrap gap-1">
              {assignees.map((asg) => (
                <Badge
                  key={asg.user_id}
                  variant="neutral"
                  title={asg.full_name || asg.username}
                  className="font-mono text-[10px]"
                >
                  {asg.username}
                </Badge>
              ))}
            </div>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        meta: { headerClassName: "text-center", cellClassName: "text-center whitespace-nowrap" },
        cell: ({ row }) => {
          const r = row.original;
          const isCompleted = r.status === "completed";
          return (
            <div onClick={(e) => e.stopPropagation()}>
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isCompleted
                      ? "border-done/30 bg-done-surface text-done hover:bg-done/15"
                      : "border-pending/40 bg-pending-surface text-pending hover:bg-pending/15"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isCompleted ? "bg-done" : "bg-pending"
                    }`}
                  />
                  <span>{isCompleted ? "Provisioned" : "Pending"}</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isCompleted ? "bg-done" : "bg-pending"
                    }`}
                  />
                  <span className={isCompleted ? "text-done" : "text-pending"}>
                    {isCompleted ? "Provisioned" : "Pending"}
                  </span>
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: "Logged At",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
            {formatDate(row.original.created_at)}
          </span>
        ),
      },
      {
        id: "actions",
        enableSorting: false,
        header: "Actions",
        meta: { headerClassName: "text-right", cellClassName: "text-right whitespace-nowrap" },
        cell: ({ row }) => {
          const r = row.original;
          const viewHref = getViewHref
            ? getViewHref(r["Ref No"])
            : `/requests/${encodeURIComponent(r["Ref No"])}`;
          return (
            <div onClick={(e) => e.stopPropagation()} className="inline-block">
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Actions for ${r["Ref No"]}`}
                  title="Actions"
                  className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MoreVertical className="w-4 h-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  aria-label={`Row actions for ${r["Ref No"]}`}
                >
                  <DropdownMenuItem
                    render={
                      <Link href={viewHref} className="w-full" />
                    }
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-primary" />
                    <span>Open workspace</span>
                  </DropdownMenuItem>
                  {isAdmin && (
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => onDeleteRecord(r["Ref No"])}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete request</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [canEdit, getViewHref, isAdmin, onDeleteRecord, onRequestStatusChange, onToggleStatus],
  );

  const hasActiveFilters = hospitalFilter !== "all" || Boolean(search);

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

            {/* Dropdown Filters: Hospital, Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Select
                value={hospitalFilter}
                onValueChange={(val) => {
                  if (val) setHospitalFilter(val);
                }}
              >
                <SelectTrigger
                  aria-label="Filter by hospital"
                  className="max-w-full sm:max-w-[180px]"
                >
                  <SelectValue placeholder="โรงพยาบาล: ทั้งหมด" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">โรงพยาบาล: ทั้งหมด</SelectItem>
                  {hospitalOptions.map((hosp) => (
                    <SelectItem key={hosp.code} value={hosp.code}>
                      {hosp.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  if (val) {
                    setStatusFilter(val as "all" | "pending" | "completed");
                  }
                }}
              >
                <SelectTrigger aria-label="Filter by status">
                  <SelectValue placeholder="สถานะ: ทั้งหมด" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">สถานะ: ทั้งหมด</SelectItem>
                  <SelectItem value="pending">สถานะ: Pending</SelectItem>
                  <SelectItem value="completed">สถานะ: Provisioned</SelectItem>
                </SelectContent>
              </Select>

              {!isOperator && onAssigneeFilterChange && (
                <Select
                  value={assigneeFilter}
                  onValueChange={(val) => {
                    if (val) onAssigneeFilterChange(val);
                  }}
                >
                  <SelectTrigger
                    aria-label="Filter by assignee"
                    className="max-w-full sm:max-w-[180px]"
                  >
                    <SelectValue placeholder="ผู้รับผิดชอบ: ทั้งหมด" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">ผู้รับผิดชอบ: ทั้งหมด</SelectItem>
                    <SelectItem value="me">งานของฉัน</SelectItem>
                    {assigneeOptions.map((opt) => (
                      <SelectItem key={opt.id} value={String(opt.id)}>
                        {opt.username}
                        {opt.full_name ? ` (${opt.full_name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>

          {/* Right: Auto-assign, Import & Export Buttons */}
          <div className="flex items-center gap-1.5 shrink-0 self-end xl:self-auto">
            {isAdmin && onAutoAssign && (
              <Button
                variant="secondary"
                size="xs"
                onClick={onAutoAssign}
                isLoading={isAutoAssigning}
                title="Auto-assign unassigned requests based on hospital responsibilities"
              >
                <UserCheck className="w-3 h-3" />
                <span>Auto-assign</span>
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

      <DataTable
        columns={columns}
        data={filteredRecords}
        getRowId={(r, idx) => r["Ref No"] || String(idx)}
        enableSorting={false}
        onRowClick={handleRowClickAction}
        emptyState={
          <div className="px-6 py-16 text-center text-muted-foreground">
            <Inbox className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
            <p className="text-xs font-semibold text-foreground">
              No access requests found
            </p>
            <p className="text-[11px] text-muted-foreground mt-1 max-w-sm mx-auto">
              {hasActiveFilters
                ? "No requests match the current search or filter criteria."
                : "The requests queue is currently clear."}
            </p>
          </div>
        }
      />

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
