"use client";

import React, { useState, useMemo, useCallback } from "react";
import type { RequestRecord } from "@/types";
import type {
  RequestAssigneeFilterOption,
  RequestHospitalFilterOption,
} from "@/lib/api";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  DataTablePagination,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import {
  Empty,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  FileSpreadsheet,
  Inbox,
  MoreHorizontal,
  Search,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { getRequestColumns, REQUEST_COLUMN_LABELS } from "./columns";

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
        isAdmin,
        getViewHref,
        onToggleStatus,
        onRequestStatusChange,
        onDeleteRecord,
      }),
    [
      canEdit,
      getViewHref,
      isAdmin,
      onDeleteRecord,
      onRequestStatusChange,
      onToggleStatus,
    ],
  );

  const hasActiveFilters = hospitalFilter !== "all" || Boolean(search);

  return (
    <DataTable
      columns={columns}
      data={filteredRecords}
      getRowId={(r, idx) => r["Ref No"] || String(idx)}
      features={{ enableSorting: false, enableHiding: true }}
      onRowClick={handleRowClickAction}
      toolbar={(table) => (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <InputGroup className="w-full sm:w-72">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  type="text"
                  value={search}
                  onChange={(e) => handleSearchInputChange(e.target.value)}
                  placeholder="Search requests..."
                  aria-label="Search requests"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                    >
                      <X />
                    </InputGroupButton>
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

              <Select
                value={hospitalFilter}
                onValueChange={(val) => {
                  if (val) setHospitalFilter(val);
                }}
              >
                <SelectTrigger
                  aria-label="Filter by hospital"
                  className="w-full sm:w-[200px]"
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
                    className="w-full sm:w-[180px]"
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
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <DataTableViewOptions
                table={table}
                columnLabels={REQUEST_COLUMN_LABELS}
              />
              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onOpenUpload}
                  title="Import PDF Request Form"
                >
                  <Upload data-icon="inline-start" />
                  <span>Import PDF</span>
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="More actions"
                    />
                  }
                >
                  {isAutoAssigning ? <Spinner /> : <MoreHorizontal />}
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isAdmin && onAutoAssign && (
                    <DropdownMenuItem
                      disabled={isAutoAssigning}
                      onClick={onAutoAssign}
                    >
                      <UserCheck />
                      <span>
                        {isAutoAssigning ? "Auto-assigning..." : "Auto-assign"}
                      </span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem render={<a href={exportUrl} download />}>
                    <FileSpreadsheet />
                    <span>Export CSV</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      )}
      emptyState={
        <Empty className="py-12">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox />
            </EmptyMedia>
            <EmptyTitle>No access requests found</EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "No requests match the current search or filter criteria."
                : "The requests queue is currently clear."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      }
      footer={() => (
        <DataTablePagination
          page={page}
          totalPages={totalPages}
          totalRecords={totalRecords}
          visibleCount={filteredRecords.length}
          onPageChange={onPageChange}
          itemLabel="items"
        />
      )}
    />
  );
};
