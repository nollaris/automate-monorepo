"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDebounce } from "use-debounce";
import {
  parsePositiveIntParam,
  readSearchParam,
  replaceUrlQuery,
  writeSearchParam,
} from "@/lib/url-state";
import { useAuth } from "@/providers/auth-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalSite,
} from "@/lib/api/hospitals";
import { saveListReturnUrl } from "@/lib/list-return-url";
import { hospitalKeys, requestKeys } from "@/lib/query-keys";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  type ColumnFiltersState,
  type PaginationState,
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
import { TooltipProvider } from "@repo/ui/components/tooltip";
import { StatusToast } from "@/components/status-toast";
import {
  Building2,
  CheckCircle2,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  Tags,
  X,
} from "lucide-react";
import { GROUP_OPTIONS, getGroupLabel } from "../_lib/hospital-meta";
import { getHospitalColumns, HOSPITAL_COLUMN_LABELS } from "./columns";
import { HospitalDetailSheet } from "./hospital-detail-sheet";

type GroupFilter = "all" | HospitalGroup;
type StatusFilter = "all" | "active" | "inactive";
type PatternFilter = "all" | "configured" | "missing";

const VALID_GROUP_FILTERS: readonly GroupFilter[] = [
  "all",
  "phyathai",
  "paolo",
  "prasit",
  "other",
];
const VALID_STATUS_FILTERS: readonly StatusFilter[] = [
  "all",
  "active",
  "inactive",
];
const VALID_PATTERN_FILTERS: readonly PatternFilter[] = [
  "all",
  "configured",
  "missing",
];
const VALID_PAGE_SIZES = [10, 15, 30, 50] as const;

function buildHospitalsSearchParams(options: {
  pageIndex: number;
  pageSize: number;
  search: string;
  groupFilter: GroupFilter;
  statusFilter: StatusFilter;
  patternFilter: PatternFilter;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.pageIndex > 0) params.set("page", String(options.pageIndex + 1));
  if (options.pageSize !== 15) params.set("limit", String(options.pageSize));
  writeSearchParam(params, options.search);
  if (options.groupFilter !== "all") params.set("group", options.groupFilter);
  if (options.statusFilter !== "all")
    params.set("status", options.statusFilter);
  if (options.patternFilter !== "all")
    params.set("pattern", options.patternFilter);
  return params;
}

function hasAnyPattern(hospital: HospitalSite): boolean {
  return (
    (hospital.name_patterns?.length ?? 0) > 0 ||
    (hospital.ref_no_patterns?.length ?? 0) > 0
  );
}

interface HospitalsManagementProps {
  showHeader?: boolean;
  initialHospitals?: HospitalSite[];
  initialError?: string;
}

export default function HospitalsManagement({
  showHeader = true,
  initialHospitals,
  initialError,
}: HospitalsManagementProps = {}) {
  const { user: currentUser } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState(() => readSearchParam(searchParams));
  const [groupFilter, setGroupFilter] = useState<GroupFilter>(() => {
    const raw = searchParams.get("group");
    return raw && (VALID_GROUP_FILTERS as readonly string[]).includes(raw)
      ? (raw as GroupFilter)
      : "all";
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const raw = searchParams.get("status");
    return raw && (VALID_STATUS_FILTERS as readonly string[]).includes(raw)
      ? (raw as StatusFilter)
      : "all";
  });
  const [patternFilter, setPatternFilter] = useState<PatternFilter>(() => {
    const raw = searchParams.get("pattern");
    return raw && (VALID_PATTERN_FILTERS as readonly string[]).includes(raw)
      ? (raw as PatternFilter)
      : "all";
  });
  const [pagination, setPagination] = useState<PaginationState>(() => {
    const urlPage = parsePositiveIntParam(searchParams.get("page"), 1);
    const parsedLimit = Number(searchParams.get("limit"));
    const pageSize = (VALID_PAGE_SIZES as readonly number[]).includes(
      parsedLimit,
    )
      ? parsedLimit
      : 15;
    return { pageIndex: urlPage - 1, pageSize };
  });

  const [debouncedSearch] = useDebounce(search, 300);

  const [selectedHospital, setSelectedHospital] = useState<HospitalSite | null>(
    null,
  );
  const [deletingHospital, setDeletingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const isAdmin = currentUser?.role === "admin";

  useEffect(() => {
    const params = buildHospitalsSearchParams({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      search: debouncedSearch,
      groupFilter,
      statusFilter,
      patternFilter,
    });
    replaceUrlQuery("/hospitals", params);
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    debouncedSearch,
    groupFilter,
    statusFilter,
    patternFilter,
  ]);

  const flushAndSaveReturnUrl = useCallback(() => {
    const params = buildHospitalsSearchParams({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      search,
      groupFilter,
      statusFilter,
      patternFilter,
    });
    const qs = params.toString();
    saveListReturnUrl("/hospitals", qs ? `/hospitals?${qs}` : "/hospitals");
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    search,
    groupFilter,
    statusFilter,
    patternFilter,
  ]);

  const hospitalsQuery = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    initialData: initialHospitals ? { hospitals: initialHospitals } : undefined,
    enabled: isAdmin,
  });

  const hospitals = useMemo(
    () => hospitalsQuery.data?.hospitals ?? [],
    [hospitalsQuery.data?.hospitals],
  );
  const loading = hospitalsQuery.isLoading;

  const stats = useMemo(() => {
    let active = 0;
    let withPatterns = 0;
    let totalRequests = 0;
    let totalUsers = 0;

    for (const h of hospitals) {
      if (h.is_active) active += 1;
      if (hasAnyPattern(h)) withPatterns += 1;
      totalRequests += h.request_count || 0;
      totalUsers += h.user_count || 0;
    }

    return {
      total: hospitals.length,
      active,
      inactive: hospitals.length - active,
      withPatterns,
      withoutPatterns: hospitals.length - withPatterns,
      totalRequests,
      totalUsers,
    };
  }, [hospitals]);

  const columnFilters = useMemo<ColumnFiltersState>(() => {
    const filters: ColumnFiltersState = [];
    if (groupFilter !== "all") {
      filters.push({ id: "hospital_group", value: groupFilter });
    }
    if (statusFilter !== "all") {
      filters.push({ id: "is_active", value: statusFilter });
    }
    return filters;
  }, [groupFilter, statusFilter]);

  const filteredHospitals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hospitals.filter((h) => {
      if (patternFilter === "configured" && !hasAnyPattern(h)) return false;
      if (patternFilter === "missing" && hasAnyPattern(h)) return false;
      if (!q) return true;
      const haystacks = [
        String(h.id),
        h.code,
        h.name_th,
        h.name_en ?? "",
        h.hospital_group,
        ...(h.name_patterns ?? []),
        ...(h.ref_no_patterns ?? []),
      ];
      return haystacks.some((val) => val.toLowerCase().includes(q));
    });
  }, [hospitals, search, patternFilter]);

  const hasActiveFilters =
    search.trim() !== "" ||
    groupFilter !== "all" ||
    statusFilter !== "all" ||
    patternFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setGroupFilter("all");
    setStatusFilter("all");
    setPatternFilter("all");
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  };

  const invalidateHospitalCaches = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
    queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
  }, [queryClient]);

  const toggleActiveMutation = useMutation({
    mutationFn: ({
      hospital,
      nextActive,
    }: {
      hospital: HospitalSite;
      nextActive: boolean;
    }) =>
      hospitalService.updateHospital(hospital.id, {
        code: hospital.code,
        name_th: hospital.name_th,
        name_en: hospital.name_en ?? null,
        hospital_group: hospital.hospital_group,
        name_patterns: hospital.name_patterns ?? [],
        ref_no_patterns: hospital.ref_no_patterns ?? [],
        is_active: nextActive,
      }),
    onMutate: ({ hospital }) => {
      setTogglingId(hospital.id);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? {
                hospitals: prev.hospitals.map((h) =>
                  h.id === updated.id ? { ...h, ...updated } : h,
                ),
              }
            : prev,
      );
      setSelectedHospital((prev) =>
        prev?.id === updated.id ? { ...prev, ...updated } : prev,
      );
      toast.success(
        updated.is_active
          ? `เปิดใช้งาน ${updated.code} แล้ว`
          : `ปิดใช้งาน ${updated.code} แล้ว`,
      );
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถเปลี่ยนสถานะไซต์ได้",
      );
    },
    onSettled: () => {
      setTogglingId(null);
    },
  });

  const updatePatternsMutation = useMutation({
    mutationFn: ({
      hospital,
      patterns,
    }: {
      hospital: HospitalSite;
      patterns: { name_patterns: string[]; ref_no_patterns: string[] };
    }) =>
      hospitalService.updateHospital(hospital.id, {
        code: hospital.code,
        name_th: hospital.name_th,
        name_en: hospital.name_en ?? null,
        hospital_group: hospital.hospital_group,
        name_patterns: patterns.name_patterns,
        ref_no_patterns: patterns.ref_no_patterns,
        is_active: hospital.is_active,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? {
                hospitals: prev.hospitals.map((h) =>
                  h.id === updated.id ? { ...h, ...updated } : h,
                ),
              }
            : prev,
      );
      setSelectedHospital((prev) =>
        prev?.id === updated.id ? { ...prev, ...updated } : prev,
      );
      toast.success(`บันทึกรูปแบบ ${updated.code} แล้ว`);
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกรูปแบบได้",
      );
    },
  });

  const handleSavePatterns = useCallback(
    (
      hospital: HospitalSite,
      patterns: { name_patterns: string[]; ref_no_patterns: string[] },
    ) => {
      updatePatternsMutation.mutate({ hospital, patterns });
    },
    [updatePatternsMutation],
  );

  const deleteMutation = useMutation({
    mutationFn: (id: number) => hospitalService.deleteHospital(id),
    onSuccess: (_res, id) => {
      const targetCode = deletingHospital?.code;
      setDeletingHospital(null);
      setSelectedHospital((prev) => (prev?.id === id ? null : prev));
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? { hospitals: prev.hospitals.filter((h) => h.id !== id) }
            : prev,
      );
      toast.success(targetCode ? `ลบ ${targetCode} แล้ว` : "ลบโรงพยาบาลแล้ว");
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลโรงพยาบาลได้",
      );
      setDeletingHospital(null);
    },
  });

  const handleToggleActive = useCallback(
    (hospital: HospitalSite, nextActive: boolean) => {
      toggleActiveMutation.mutate({ hospital, nextActive });
    },
    [toggleActiveMutation],
  );

  const handleViewDetail = useCallback((hospital: HospitalSite) => {
    setSelectedHospital(hospital);
  }, []);

  const handleOpenDelete = useCallback((hospital: HospitalSite) => {
    setDeletingHospital(hospital);
  }, []);

  const columns = useMemo(
    () =>
      getHospitalColumns({
        togglingId,
        onToggleActive: handleToggleActive,
        onViewDetail: handleViewDetail,
        onBeforeNavigateEdit: flushAndSaveReturnUrl,
        onDelete: handleOpenDelete,
      }),
    [
      togglingId,
      handleToggleActive,
      handleViewDetail,
      flushAndSaveReturnUrl,
      handleOpenDelete,
    ],
  );

  if (!isAdmin) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardHeader>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardHeader>
      </Card>
    );
  }

  const errorMessage = hospitalsQuery.isError
    ? hospitalsQuery.error instanceof Error
      ? hospitalsQuery.error.message
      : "ไม่สามารถโหลดข้อมูลโรงพยาบาลได้"
    : initialError && !initialHospitals
      ? initialError
      : "";

  return (
    <TooltipProvider delay={150}>
      <div className="w-full space-y-4">
        <div
          className={
            showHeader
              ? "flex items-start justify-between gap-3"
              : "flex justify-end"
          }
        >
          {showHeader && (
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-foreground">
                ไซต์โรงพยาบาล
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">
                จัดการข้อมูลไซต์และรูปแบบจับคู่เอกสาร
              </p>
            </div>
          )}
          <Button
            size="sm"
            className="shrink-0"
            nativeButton={false}
            render={
              <Link href="/hospitals/new" onClick={flushAndSaveReturnUrl} />
            }
          >
            <Plus data-icon="inline-start" />
            <span>เพิ่มโรงพยาบาล</span>
          </Button>
        </div>

        {!loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs">ทั้งหมด</CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {stats.total.toLocaleString("th-TH")}
                </CardTitle>
                <CardAction>
                  <Building2 className="size-4 text-muted-foreground" />
                </CardAction>
              </CardHeader>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs">
                  ใช้งานอยู่
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {stats.active.toLocaleString("th-TH")}
                </CardTitle>
                <CardAction>
                  <CheckCircle2 className="size-4 text-muted-foreground" />
                </CardAction>
              </CardHeader>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs">
                  มีรูปแบบจับคู่
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {stats.withPatterns.toLocaleString("th-TH")}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    / {stats.total}
                  </span>
                </CardTitle>
                <CardAction>
                  <Tags className="size-4 text-muted-foreground" />
                </CardAction>
              </CardHeader>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardDescription className="text-xs">
                  คำขอที่เชื่อมโยง
                </CardDescription>
                <CardTitle className="text-2xl font-semibold tabular-nums">
                  {stats.totalRequests.toLocaleString("th-TH")}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    ({stats.totalUsers} ผู้ใช้)
                  </span>
                </CardTitle>
                <CardAction>
                  <Link2 className="size-4 text-muted-foreground" />
                </CardAction>
              </CardHeader>
            </Card>
          </div>
        )}

        {errorMessage && <StatusToast tone="error" message={errorMessage} />}

        <DataTable
          columns={columns}
          data={filteredHospitals}
          isLoading={loading}
          loadingRows={6}
          getRowId={(h) => String(h.id)}
          columnFilters={columnFilters}
          pagination={pagination}
          onPaginationChange={setPagination}
          autoResetPageIndex={false}
          initialColumnVisibility={{ id: false, created_at: false }}
          onRowClick={(hospital) => setSelectedHospital(hospital)}
          rowClassName={() => "cursor-pointer"}
          features={{
            enableSorting: true,
            enableFiltering: true,
            enableHiding: true,
            enablePagination: true,
          }}
          toolbar={(table) => (
            <DataTableToolbar
              actions={
                <DataTableViewOptions
                  table={table}
                  columnLabels={HOSPITAL_COLUMN_LABELS}
                  label="มุมมอง"
                />
              }
            >
              <InputGroup className="w-full sm:w-64">
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                  }}
                  placeholder="ค้นหารหัส ชื่อ รูปแบบ..."
                  aria-label="ค้นหาไซต์โรงพยาบาล"
                />
                {search && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      size="icon-xs"
                      onClick={() => {
                        setSearch("");
                        setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                      }}
                      aria-label="ล้างคำค้นหา"
                    >
                      <X />
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>

              <Select
                value={groupFilter}
                onValueChange={(val) => {
                  setGroupFilter(val as GroupFilter);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
              >
                <SelectTrigger aria-label="กรองตามกลุ่ม" className="min-w-32">
                  <SelectValue>
                    {groupFilter === "all"
                      ? "กลุ่มทั้งหมด"
                      : getGroupLabel(groupFilter)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">กลุ่มทั้งหมด</SelectItem>
                  {GROUP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as StatusFilter);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
              >
                <SelectTrigger aria-label="กรองตามสถานะ" className="min-w-32">
                  <SelectValue>
                    {statusFilter === "all"
                      ? "สถานะทั้งหมด"
                      : statusFilter === "active"
                        ? "ใช้งานอยู่"
                        : "ปิดใช้งาน"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">สถานะทั้งหมด</SelectItem>
                  <SelectItem value="active">ใช้งานอยู่</SelectItem>
                  <SelectItem value="inactive">ปิดใช้งาน</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={patternFilter}
                onValueChange={(val) => {
                  setPatternFilter(val as PatternFilter);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
              >
                <SelectTrigger aria-label="กรองตามรูปแบบ" className="min-w-32">
                  <SelectValue>
                    {patternFilter === "all"
                      ? "รูปแบบทั้งหมด"
                      : patternFilter === "configured"
                        ? "มีรูปแบบ"
                        : "ยังไม่มีรูปแบบ"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">รูปแบบทั้งหมด</SelectItem>
                  <SelectItem value="configured">มีรูปแบบ</SelectItem>
                  <SelectItem value="missing">ยังไม่มีรูปแบบ</SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                >
                  <X data-icon="inline-start" />
                  ล้างตัวกรอง
                </Button>
              )}
            </DataTableToolbar>
          )}
          emptyState={
            hospitals.length === 0 ? (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Building2 />
                  </EmptyMedia>
                  <EmptyTitle>ยังไม่มีข้อมูลโรงพยาบาล</EmptyTitle>
                  <EmptyDescription>
                    เริ่มต้นเพิ่มไซต์โรงพยาบาลใหม่
                  </EmptyDescription>
                </EmptyHeader>
                <Button
                  size="sm"
                  nativeButton={false}
                  render={
                    <Link
                      href="/hospitals/new"
                      onClick={flushAndSaveReturnUrl}
                    />
                  }
                >
                  <Plus data-icon="inline-start" />
                  <span>เพิ่มโรงพยาบาล</span>
                </Button>
              </Empty>
            ) : (
              <Empty className="py-10">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Search />
                  </EmptyMedia>
                  <EmptyTitle>ไม่พบรายการที่ตรงเงื่อนไข</EmptyTitle>
                  <EmptyDescription>ลองปรับคำค้นหาหรือตัวกรอง</EmptyDescription>
                </EmptyHeader>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={clearFilters}
                  >
                    ล้างตัวกรอง
                  </Button>
                )}
              </Empty>
            )
          }
          footer={(table) =>
            table.getFilteredRowModel().rows.length > 0 ? (
              <DataTablePagination
                table={table}
                pageSizeOptions={[...VALID_PAGE_SIZES]}
                itemLabel="รายการ"
              />
            ) : null
          }
        />

        <HospitalDetailSheet
          hospital={selectedHospital}
          open={Boolean(selectedHospital)}
          isSaving={updatePatternsMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setSelectedHospital(null);
          }}
          onSavePatterns={handleSavePatterns}
          onBeforeNavigateEdit={flushAndSaveReturnUrl}
        />

        <AlertDialog
          open={!!deletingHospital}
          onOpenChange={(open) =>
            !deleteMutation.isPending && !open && setDeletingHospital(null)
          }
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>ลบไซต์โรงพยาบาล</AlertDialogTitle>
              {deletingHospital && deletingHospital.request_count > 0 ? (
                <AlertDialogDescription>
                  <span className="font-mono font-semibold text-foreground">
                    {deletingHospital.code}
                  </span>{" "}
                  เชื่อมโยงกับคำขอ{" "}
                  <span className="font-semibold text-foreground">
                    {deletingHospital.request_count}
                  </span>{" "}
                  รายการ กรุณาปิดใช้งานแทน
                </AlertDialogDescription>
              ) : (
                <AlertDialogDescription>
                  ยืนยันลบ{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {deletingHospital?.code}
                  </span>{" "}
                  ({deletingHospital?.name_th}) ถาวร?
                </AlertDialogDescription>
              )}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteMutation.isPending}>
                ยกเลิก
              </AlertDialogCancel>
              {deletingHospital && deletingHospital.request_count > 0 ? (
                <Button
                  nativeButton={false}
                  render={
                    <Link
                      href={`/hospitals/${deletingHospital.id}`}
                      onClick={() => {
                        flushAndSaveReturnUrl();
                        setDeletingHospital(null);
                      }}
                    />
                  }
                >
                  ไปหน้าแก้ไข
                </Button>
              ) : (
                <AlertDialogAction
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    if (deletingHospital) {
                      deleteMutation.mutate(deletingHospital.id);
                    }
                  }}
                >
                  {deleteMutation.isPending ? "กำลังลบ..." : "ลบโรงพยาบาล"}
                </AlertDialogAction>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </TooltipProvider>
  );
}
