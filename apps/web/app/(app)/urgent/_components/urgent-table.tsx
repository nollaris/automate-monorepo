"use client";

import React, { useEffect, useMemo, useRef } from "react";
import type {
  UrgentMatchStatus,
  UrgentRequestItem,
  UrgentStatus,
} from "@/lib/api/urgent";
import type {
  RequestAssigneeFilterOption,
  RequestHospitalFilterOption,
} from "@/lib/api/requests";
import { Button } from "@repo/ui/components/button";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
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
import { Inbox, RotateCcw, Search, X } from "lucide-react";
import {
  getUrgentColumns,
  URGENT_COLUMN_LABELS,
  URGENT_MATCH_LABEL,
  URGENT_STATUS_LABEL,
} from "./columns";

interface UrgentTableProps {
  records: UrgentRequestItem[];
  isLoading?: boolean;
  isFetching?: boolean;
  isAdmin: boolean;
  isOperator?: boolean;
  page?: number;
  totalPages?: number;
  totalRecords?: number;
  onPageChange?: (page: number) => void;
  searchValue: string;
  onSearchChange: (q: string) => void;
  statusFilter: "all" | UrgentStatus;
  onStatusFilterChange: (status: "all" | UrgentStatus) => void;
  matchFilter: "all" | UrgentMatchStatus;
  onMatchFilterChange: (matchStatus: "all" | UrgentMatchStatus) => void;
  hospitalFilter: string;
  onHospitalFilterChange: (hospital: string) => void;
  hospitalOptions?: RequestHospitalFilterOption[];
  assigneeFilter: string;
  onAssigneeFilterChange: (assignee: string) => void;
  assigneeOptions?: RequestAssigneeFilterOption[];
  onResetFilters: () => void;
  onBeforeNavigate?: () => void;
  onDeleteClick?: (item: UrgentRequestItem) => void;
  deletingId?: number | null;
}

export const UrgentTable: React.FC<UrgentTableProps> = ({
  records,
  isLoading = false,
  isFetching = false,
  isAdmin,
  isOperator = false,
  page = 1,
  totalPages = 1,
  totalRecords,
  onPageChange,
  searchValue,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  matchFilter,
  onMatchFilterChange,
  hospitalFilter,
  onHospitalFilterChange,
  hospitalOptions: apiHospitalOptions = [],
  assigneeFilter,
  onAssigneeFilterChange,
  assigneeOptions = [],
  onResetFilters,
  onBeforeNavigate,
  onDeleteClick,
  deletingId = null,
}) => {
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

  const hospitalOptions = useMemo(() => {
    const codes = new Set<string>(apiHospitalOptions.map((h) => h.code));
    records.forEach((r) => {
      r.hospitals.forEach((h) => {
        if (h.code) codes.add(h.code);
      });
    });
    if (hospitalFilter !== "all") {
      codes.add(hospitalFilter);
    }
    return Array.from(codes)
      .map((code) => ({ code, label: code }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [apiHospitalOptions, records, hospitalFilter]);

  const columns = useMemo(
    () =>
      getUrgentColumns({
        isAdmin,
        deletingId,
        onDeleteClick,
        onBeforeNavigate,
      }),
    [isAdmin, deletingId, onDeleteClick, onBeforeNavigate],
  );

  const hasActiveFilters =
    Boolean(searchValue) ||
    statusFilter !== "all" ||
    matchFilter !== "all" ||
    hospitalFilter !== "all" ||
    (!isOperator && assigneeFilter !== "all");

  return (
    <DataTable
      columns={columns}
      data={records}
      isLoading={isLoading}
      loadingRows={8}
      getRowId={(r) => String(r.id)}
      features={{
        enableSorting: false,
        enableHiding: true,
      }}
      toolbar={(table) => (
        <DataTableToolbar
          actions={
            <>
              {isFetching && !isLoading && (
                <span
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  <Spinner className="size-3.5" />
                  <span className="hidden sm:inline">กำลังอัปเดต</span>
                </span>
              )}
              <DataTableViewOptions
                table={table}
                columnLabels={URGENT_COLUMN_LABELS}
                label="คอลัมน์"
              />
            </>
          }
        >
          <InputGroup className="w-full sm:max-w-xs">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              ref={searchInputRef}
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหารหัส, Request ID, ชื่อ, รหัสพนักงาน..."
              aria-label="ค้นหางานเร่งด่วน"
            />
            {searchValue ? (
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="icon-xs"
                  onClick={() => onSearchChange("")}
                  aria-label="ล้างคำค้นหา"
                >
                  <X />
                </InputGroupButton>
              </InputGroupAddon>
            ) : (
              <InputGroupAddon align="inline-end" className="hidden sm:flex">
                <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded border border-border bg-muted px-1.5 font-mono text-xs font-medium text-muted-foreground">
                  /
                </kbd>
              </InputGroupAddon>
            )}
          </InputGroup>

          <Select
            value={statusFilter}
            onValueChange={(val) => {
              if (val) onStatusFilterChange(val as "all" | UrgentStatus);
            }}
          >
            <SelectTrigger
              aria-label="กรองตามสถานะ"
              className="h-8 w-full text-xs sm:w-40"
            >
              <SelectValue>
                {statusFilter === "all"
                  ? "สถานะทั้งหมด"
                  : URGENT_STATUS_LABEL[statusFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">สถานะทั้งหมด</SelectItem>
              <SelectItem value="pending">รอดำเนินการ</SelectItem>
              <SelectItem value="in_progress">กำลังดำเนินการ</SelectItem>
              <SelectItem value="completed">เสร็จสิ้น</SelectItem>
              <SelectItem value="cancelled">ยกเลิก</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={matchFilter}
            onValueChange={(val) => {
              if (val) onMatchFilterChange(val as "all" | UrgentMatchStatus);
            }}
          >
            <SelectTrigger
              aria-label="กรองตามสถานะการจับคู่"
              className="h-8 w-full text-xs sm:w-44"
            >
              <SelectValue>
                {matchFilter === "all"
                  ? "การจับคู่ทั้งหมด"
                  : URGENT_MATCH_LABEL[matchFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">การจับคู่ทั้งหมด</SelectItem>
              <SelectItem value="unmatched">ยังไม่จับคู่</SelectItem>
              <SelectItem value="needs_review">รอตรวจสอบจับคู่</SelectItem>
              <SelectItem value="matched">จับคู่แล้ว</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={hospitalFilter}
            onValueChange={(val) => {
              if (val) onHospitalFilterChange(val);
            }}
          >
            <SelectTrigger
              aria-label="กรองตามโรงพยาบาล"
              className="h-8 w-full text-xs sm:w-48"
            >
              <SelectValue>
                {hospitalFilter === "all"
                  ? "โรงพยาบาลทั้งหมด"
                  : hospitalOptions.find((h) => h.code === hospitalFilter)
                      ?.label || hospitalFilter}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">โรงพยาบาลทั้งหมด</SelectItem>
              {hospitalOptions.map((hosp) => (
                <SelectItem key={hosp.code} value={hosp.code}>
                  {hosp.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {!isOperator && (
            <Select
              value={assigneeFilter}
              onValueChange={(val) => {
                if (val) onAssigneeFilterChange(val);
              }}
            >
              <SelectTrigger
                aria-label="กรองตามผู้รับผิดชอบ"
                className="h-8 w-full text-xs sm:w-44"
              >
                <SelectValue>
                  {assigneeFilter === "all"
                    ? "ผู้รับผิดชอบทั้งหมด"
                    : assigneeFilter === "me"
                      ? "งานของฉัน"
                      : (() => {
                          const match = assigneeOptions.find(
                            (opt) => String(opt.id) === assigneeFilter,
                          );
                          return match ? match.username : assigneeFilter;
                        })()}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ผู้รับผิดชอบทั้งหมด</SelectItem>
                <SelectItem value="me">งานของฉัน</SelectItem>
                {assigneeOptions.map((opt) => (
                  <SelectItem key={opt.id} value={String(opt.id)}>
                    {opt.username}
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
              onClick={onResetFilters}
              className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw data-icon="inline-start" />
              <span>ล้างตัวกรอง</span>
            </Button>
          )}
        </DataTableToolbar>
      )}
      emptyState={
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Inbox />
            </EmptyMedia>
            <EmptyTitle>
              {hasActiveFilters
                ? "ไม่พบรายการงานเร่งด่วน"
                : "ยังไม่มีงานเร่งด่วน"}
            </EmptyTitle>
            <EmptyDescription>
              {hasActiveFilters
                ? "ไม่พบงานเร่งด่วนที่ตรงกับเงื่อนไขการค้นหาหรือตัวกรองที่เลือก"
                : 'กดปุ่ม "อัปโหลด PDF" หรือ "กรอกเอง" เพื่อสร้างรายการใหม่'}
            </EmptyDescription>
          </EmptyHeader>
          {hasActiveFilters && (
            <EmptyContent>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onResetFilters}
              >
                <RotateCcw data-icon="inline-start" />
                <span>ล้างตัวกรอง</span>
              </Button>
            </EmptyContent>
          )}
        </Empty>
      }
      footer={() => (
        <DataTablePagination
          page={page}
          totalPages={totalPages}
          totalRecords={totalRecords}
          visibleCount={records.length}
          pageSize={20}
          onPageChange={onPageChange}
          isLoading={isLoading || isFetching}
          itemLabel="รายการ"
        />
      )}
    />
  );
};
