"use client";

import React, { useState, useMemo, useCallback, useEffect, useRef } from "react";
import type { RequestRecord } from "@/types";
import type {
  RequestAssigneeFilterOption,
  RequestHospitalFilterOption,
  RequestsSummaryResponse,
} from "@/lib/api";
import type { RequestScopeFilter } from "../page";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  DataTablePagination,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Spinner } from "@repo/ui/components/spinner";
import { Tabs, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import {
  ArrowUpDown,
  Globe,
  Inbox,
  Mail,
  RotateCcw,
  Search,
  Server,
  Shield,
  Upload,
  Wifi,
  X,
} from "lucide-react";
import { getRequestColumns, REQUEST_COLUMN_LABELS } from "./columns";

export type RequestSortOption =
  | "ref_no_asc"
  | "ref_no_desc"
  | "created_at_desc"
  | "created_at_asc";

interface RequestsTableProps {
  records: RequestRecord[];
  isLoading?: boolean;
  isFetching?: boolean;
  summary?: RequestsSummaryResponse;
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
  scopeFilter?: RequestScopeFilter;
  onScopeFilterChange?: (scope: RequestScopeFilter) => void;
  hospitalFilter?: string;
  onHospitalFilterChange?: (hospital: string) => void;
  hospitalOptions?: RequestHospitalFilterOption[];
  assigneeFilter?: string;
  onAssigneeFilterChange?: (assignee: string) => void;
  assigneeOptions?: RequestAssigneeFilterOption[];
  sortOption?: RequestSortOption;
  onSortOptionChange?: (sort: RequestSortOption) => void;
  onResetFilters?: () => void;
  isOperator?: boolean;
  onAutoAssign?: () => void;
  isAutoAssigning?: boolean;
  compact?: boolean;
}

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

const SCOPE_OPTIONS: {
  value: RequestScopeFilter;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  countKey?: "ad" | "mailbox" | "internet" | "webapp" | "vpn";
}[] = [
  { value: "all", label: "All scopes" },
  { value: "ad", label: "AD", icon: Server, countKey: "ad" },
  { value: "email", label: "Mailbox", icon: Mail, countKey: "mailbox" },
  { value: "internet", label: "Internet", icon: Wifi, countKey: "internet" },
  { value: "webapp", label: "Web App", icon: Globe, countKey: "webapp" },
  { value: "vpn", label: "VPN", icon: Shield, countKey: "vpn" },
];

const SORT_LABELS: Record<RequestSortOption, string> = {
  ref_no_asc: "Ref No (A–Z)",
  ref_no_desc: "Ref No (Z–A)",
  created_at_desc: "Newest first",
  created_at_asc: "Oldest first",
};

function getRecordHospitalEntries(
  r: RequestRecord,
): { code: string; label: string }[] {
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
}

export const RequestsTable: React.FC<RequestsTableProps> = ({
  records,
  isLoading = false,
  isFetching = false,
  summary,
  onToggleStatus,
  onRequestStatusChange,
  onOpenUpload,
  onOpenView,
  onRowClick,
  canEdit,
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
  assigneeFilter = "all",
  onAssigneeFilterChange,
  assigneeOptions = [],
  sortOption = "ref_no_asc",
  onSortOptionChange,
  onResetFilters,
  isOperator = false,
}) => {
  const [internalSearch, setInternalSearch] = useState("");
  const [internalStatusFilter, setInternalStatusFilter] = useState<
    "all" | "pending" | "completed"
  >("pending");
  const [internalScopeFilter, setInternalScopeFilter] =
    useState<RequestScopeFilter>("all");
  const [internalHospitalFilter, setInternalHospitalFilter] = useState("all");

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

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

  const setScopeFilter = (nextScope: RequestScopeFilter) => {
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

  const handleResetAll = () => {
    if (onResetFilters) {
      onResetFilters();
    } else {
      handleClearSearch();
      setScopeFilter("all");
      setHospitalFilter("all");
      onAssigneeFilterChange?.("all");
      setStatusFilter("pending");
    }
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

  const columns = useMemo(
    () =>
      getRequestColumns({
        canEdit,
        onToggleStatus,
        onRequestStatusChange,
      }),
    [canEdit, onRequestStatusChange, onToggleStatus],
  );

  const hasActiveFilters =
    hospitalFilter !== "all" ||
    scopeFilter !== "all" ||
    (!isOperator && assigneeFilter !== "all") ||
    Boolean(search);

  return (
    <DataTable
      columns={columns}
      data={filteredRecords}
      isLoading={isLoading}
      loadingRows={8}
      getRowId={(r, idx) => r["Ref No"] || String(idx)}
      features={{ enableSorting: false, enableHiding: true }}
      onRowClick={handleRowClickAction}
      rowClassName={() => "group transition-colors"}
      toolbar={(table) => (
        <div className="rounded-lg border border-border bg-card p-3 space-y-2.5">
          {/* Primary Command Row: Search + Status Tabs + Sort & Columns */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
              <InputGroup className="w-full sm:max-w-xs">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder="Search ref, name, ID, department..."
                  aria-label="Search requests"
                />
                {search ? (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                    >
                      <X />
                    </InputGroupButton>
                  </InputGroupAddon>
                ) : (
                  <InputGroupAddon align="inline-end" className="hidden sm:flex">
                    <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground">
                      /
                    </kbd>
                  </InputGroupAddon>
                )}
              </InputGroup>

              <Tabs
                value={statusFilter}
                onValueChange={(val) => {
                  if (
                    val === "all" ||
                    val === "pending" ||
                    val === "completed"
                  ) {
                    setStatusFilter(val);
                  }
                }}
              >
                <TabsList>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="completed">Provisioned</TabsTrigger>
                  <TabsTrigger value="all">All</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isFetching && !isLoading && (
                <span
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  <Spinner className="size-3.5" />
                  <span className="hidden sm:inline">Updating</span>
                </span>
              )}

              {onSortOptionChange && (
                <Select
                  value={sortOption}
                  onValueChange={(val) => {
                    if (val) onSortOptionChange(val as RequestSortOption);
                  }}
                >
                  <SelectTrigger
                    aria-label="Sort requests"
                    className="h-8 w-40 text-xs"
                  >
                    <ArrowUpDown className="size-3.5 text-muted-foreground mr-1 shrink-0" />
                    <SelectValue>{SORT_LABELS[sortOption]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectItem value="ref_no_asc">Ref No (A–Z)</SelectItem>
                    <SelectItem value="ref_no_desc">Ref No (Z–A)</SelectItem>
                    <SelectItem value="created_at_desc">Newest first</SelectItem>
                    <SelectItem value="created_at_asc">Oldest first</SelectItem>
                  </SelectContent>
                </Select>
              )}

              <DataTableViewOptions
                table={table}
                columnLabels={REQUEST_COLUMN_LABELS}
              />
            </div>
          </div>

          {/* Secondary Filter Strip: Scope Pills + Hospital + Assignee + Reset */}
          <div className="flex flex-col gap-2 border-t border-border/70 pt-2.5 xl:flex-row xl:items-center xl:justify-between">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter by entitlement scope"
            >
              {SCOPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isActive = scopeFilter === opt.value;
                const count =
                  opt.countKey && summary?.entitlement_counts
                    ? summary.entitlement_counts[opt.countKey]
                    : undefined;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setScopeFilter(opt.value)}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isActive
                        ? "border-foreground/20 bg-foreground text-background"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {Icon && <Icon className="size-3" />}
                    <span>{opt.label}</span>
                    {count !== undefined && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          isActive ? "text-background/80" : "text-muted-foreground/80"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={hospitalFilter}
                onValueChange={(val) => {
                  if (val) setHospitalFilter(val);
                }}
              >
                <SelectTrigger
                  aria-label="Filter by hospital"
                  className="h-8 w-full sm:w-52 text-xs"
                >
                  <SelectValue placeholder="All hospitals" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All hospitals</SelectItem>
                  {hospitalOptions.map((hosp) => (
                    <SelectItem key={hosp.code} value={hosp.code}>
                      {hosp.label}
                    </SelectItem>
                  ))}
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
                    className="h-8 w-full sm:w-44 text-xs"
                  >
                    <SelectValue placeholder="All assignees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All assignees</SelectItem>
                    <SelectItem value="me">Assigned to me</SelectItem>
                    {assigneeOptions.map((opt) => (
                      <SelectItem key={opt.id} value={String(opt.id)}>
                        {opt.username}
                        {opt.full_name ? ` (${opt.full_name})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetAll}
                  className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw data-icon="inline-start" />
                  <span>Reset</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
      emptyState={
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox />
            </EmptyMedia>
            <EmptyTitle>No access requests found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "No requests match your current search or filter selection."
                : statusFilter === "pending"
                  ? "No pending requests in the queue right now."
                  : "The requests queue is currently empty."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetAll}
              >
                <RotateCcw data-icon="inline-start" />
                <span>Reset filters</span>
              </Button>
            ) : (
              canEdit && (
                <Button type="button" size="sm" onClick={onOpenUpload}>
                  <Upload data-icon="inline-start" />
                  <span>Import PDF</span>
                </Button>
              )
            )}
          </EmptyContent>
        </Empty>
      }
      footer={() => (
        <DataTablePagination
          page={page}
          totalPages={totalPages}
          totalRecords={totalRecords}
          visibleCount={filteredRecords.length}
          onPageChange={onPageChange}
          isLoading={isLoading || isFetching}
          itemLabel="requests"
        />
      )}
    />
  );
};
