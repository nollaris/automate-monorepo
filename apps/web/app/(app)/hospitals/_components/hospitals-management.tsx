"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
  type HospitalSite,
} from "@/lib/api/hospitals";
import { saveListReturnUrl } from "@/lib/list-return-url";
import { hospitalKeys, requestKeys } from "@/lib/query-keys";
import { cn } from "@repo/ui/lib/utils";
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
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
  type ColumnFiltersState,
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
import { StatusToast } from "@/components/status-toast";
import Link from "next/link";
import { Building2, Plus, Search, ShieldAlert, X } from "lucide-react";
import { GROUP_OPTIONS, getGroupStyle } from "../_lib/hospital-meta";
import { getHospitalColumns, HOSPITAL_COLUMN_LABELS } from "./columns";
import { HospitalCreateDialog } from "./hospital-create-dialog";
import { HospitalDetailSheet } from "./hospital-detail-sheet";
import { OverviewStripSkeleton } from "./hospitals-skeleton";

type GroupFilter = "all" | HospitalGroup;
type StatusFilter = "all" | "active" | "inactive";

export default function HospitalsManagement() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(
    null,
  );
  const [deletingHospital, setDeletingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const isAdmin = currentUser?.role === "admin";

  const hospitalsQuery = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    enabled: isAdmin,
  });

  const hospitals = useMemo(
    () => hospitalsQuery.data?.hospitals ?? [],
    [hospitalsQuery.data?.hospitals],
  );
  const loading = hospitalsQuery.isLoading;

  const selectedHospital = useMemo(
    () => hospitals.find((h) => h.id === selectedHospitalId) ?? null,
    [hospitals, selectedHospitalId],
  );

  const stats = useMemo(() => {
    let active = 0;
    let withPatterns = 0;
    let totalRequests = 0;
    let totalUsers = 0;
    const byGroup: Record<HospitalGroup, number> = {
      phyathai: 0,
      paolo: 0,
      prasit: 0,
      other: 0,
    };

    for (const h of hospitals) {
      if (h.is_active) active += 1;
      if (
        (h.name_patterns?.length ?? 0) > 0 ||
        (h.ref_no_patterns?.length ?? 0) > 0
      ) {
        withPatterns += 1;
      }
      totalRequests += h.request_count || 0;
      totalUsers += h.user_count || 0;
      byGroup[h.hospital_group] = (byGroup[h.hospital_group] ?? 0) + 1;
    }

    return {
      total: hospitals.length,
      active,
      withPatterns,
      totalRequests,
      totalUsers,
      byGroup,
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
    if (!q) return hospitals;
    return hospitals.filter((h) => {
      const haystacks = [
        h.code,
        h.name_th,
        h.name_en ?? "",
        h.hospital_group,
        ...(h.name_patterns ?? []),
        ...(h.ref_no_patterns ?? []),
      ];
      return haystacks.some((val) => val.toLowerCase().includes(q));
    });
  }, [hospitals, search]);

  const hasActiveFilters =
    search.trim() !== "" || groupFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setGroupFilter("all");
    setStatusFilter("all");
  };

  const rememberListUrl = useCallback(() => {
    saveListReturnUrl("/hospitals", "/hospitals");
  }, []);

  const invalidateHospitalCaches = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
    queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: (payload: HospitalPayload) =>
      hospitalService.createHospital(payload),
    onSuccess: (created) => {
      setCreateOpen(false);
      toast.success(`เพิ่มไซต์โรงพยาบาล ${created.code} เรียบร้อยแล้ว`);
      invalidateHospitalCaches();
    },
  });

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
      toast.success(
        updated.is_active
          ? `เปิดใช้งานไซต์ ${updated.code} แล้ว`
          : `ปิดใช้งานไซต์ ${updated.code} แล้ว`,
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

  const deleteMutation = useMutation({
    mutationFn: (id: number) => hospitalService.deleteHospital(id),
    onSuccess: (_res, id) => {
      const targetCode = deletingHospital?.code;
      setDeletingHospital(null);
      if (selectedHospitalId === id) {
        setSelectedHospitalId(null);
      }
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? { hospitals: prev.hospitals.filter((h) => h.id !== id) }
            : prev,
      );
      toast.success(
        targetCode
          ? `ลบไซต์โรงพยาบาล ${targetCode} แล้ว`
          : "ลบไซต์โรงพยาบาลเรียบร้อยแล้ว",
      );
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลโรงพยาบาลได้",
      );
      setDeletingHospital(null);
    },
  });

  const handleInspect = useCallback((hospital: HospitalSite) => {
    setSelectedHospitalId(hospital.id);
  }, []);

  const handleToggleActive = useCallback(
    (hospital: HospitalSite, nextActive: boolean) => {
      toggleActiveMutation.mutate({ hospital, nextActive });
    },
    [toggleActiveMutation],
  );

  const handleOpenDelete = useCallback((hospital: HospitalSite) => {
    setDeletingHospital(hospital);
  }, []);

  const handleCreateSubmit = async (payload: HospitalPayload) => {
    await createMutation.mutateAsync(payload);
  };

  const columns = useMemo(
    () =>
      getHospitalColumns({
        togglingId,
        onInspect: handleInspect,
        onToggleActive: handleToggleActive,
        onBeforeNavigateEdit: rememberListUrl,
        onDelete: handleOpenDelete,
      }),
    [
      togglingId,
      handleInspect,
      handleToggleActive,
      rememberListUrl,
      handleOpenDelete,
    ],
  );

  if (!isAdmin) {
    return (
      <div className="w-full py-12">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>ต้องใช้สิทธิ์ผู้ดูแลระบบ</EmptyTitle>
            <EmptyDescription>
              เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถจัดการข้อมูลโรงพยาบาลและรูปแบบการจับคู่เอกสารได้
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">
            ไซต์โรงพยาบาล
          </h1>
          <p className="mt-0.5 max-w-prose text-xs text-muted-foreground">
            จัดการชื่อโรงพยาบาลและรูปแบบการจับคู่เอกสารสำหรับอ่านไฟล์ PDF
            และซิงก์พอร์ทัล
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => setCreateOpen(true)}
          className="shrink-0"
        >
          <Plus data-icon="inline-start" />
          <span>เพิ่มโรงพยาบาล</span>
        </Button>
      </div>

      {/* Compact Hospital Network Overview & Group Filter Strip */}
      {loading ? (
        <OverviewStripSkeleton />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-3 text-xs">
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">ไซต์ทั้งหมด</span>
              <span className="text-base font-semibold tabular-nums text-foreground">
                {stats.total.toLocaleString("th-TH")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">ใช้งานอยู่</span>
              <span className="text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {stats.active.toLocaleString("th-TH")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">ตั้งค่ารูปแบบแล้ว</span>
              <span className="text-base font-semibold tabular-nums text-foreground">
                {stats.withPatterns.toLocaleString("th-TH")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">คำขอที่เชื่อมโยง</span>
              <span className="text-base font-semibold tabular-nums text-foreground">
                {stats.totalRequests.toLocaleString("th-TH")}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-muted-foreground">ผู้ใช้งาน</span>
              <span className="text-base font-semibold tabular-nums text-foreground">
                {stats.totalUsers.toLocaleString("th-TH")}
              </span>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5 px-4 py-2.5"
            role="tablist"
            aria-label="กรองตามกลุ่มโรงพยาบาล"
          >
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === "all"}
              onClick={() => setGroupFilter("all")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                groupFilter === "all"
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-transparent bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span>ทั้งหมด</span>
              <span className="tabular-nums opacity-75">{stats.total}</span>
            </button>

            {GROUP_OPTIONS.map((opt) => {
              const style = getGroupStyle(opt.value);
              const selected = groupFilter === opt.value;
              const count = stats.byGroup[opt.value] ?? 0;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setGroupFilter(opt.value)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                    selected
                      ? style.activeChip
                      : "border-transparent bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-1.5 rounded-full", style.dot)}
                  />
                  <span>{opt.label}</span>
                  <span className="tabular-nums opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {hospitalsQuery.isError && (
        <StatusToast
          tone="error"
          message={
            hospitalsQuery.error instanceof Error
              ? hospitalsQuery.error.message
              : "ไม่สามารถโหลดข้อมูลโรงพยาบาลได้"
          }
        />
      )}

      <DataTable
        columns={columns}
        data={filteredHospitals}
        isLoading={loading}
        loadingRows={6}
        getRowId={(h) => String(h.id)}
        onRowClick={(hospital) => setSelectedHospitalId(hospital.id)}
        rowClassName={(hospital) =>
          cn(
            "cursor-pointer transition-colors",
            selectedHospitalId === hospital.id && "bg-accent/60",
          )
        }
        columnFilters={columnFilters}
        initialColumnVisibility={{ updated_at: false }}
        initialPagination={{ pageIndex: 0, pageSize: 15 }}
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
            <InputGroup className="w-full sm:w-72">
              <InputGroupAddon>
                <Search />
              </InputGroupAddon>
              <InputGroupInput
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหารหัส ชื่อ หรือรูปแบบ..."
                aria-label="ค้นหาไซต์โรงพยาบาล"
              />
              {search && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    onClick={() => setSearch("")}
                    aria-label="ล้างคำค้นหา"
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>

            <Select
              value={statusFilter}
              onValueChange={(val) => setStatusFilter(val as StatusFilter)}
            >
              <SelectTrigger aria-label="กรองตามสถานะ" className="min-w-36">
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
                  เพิ่มไซต์โรงพยาบาลและตั้งค่ารูปแบบเอกสารเพื่อเปิดใช้งานการจับคู่คำขอ
                </EmptyDescription>
              </EmptyHeader>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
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
                <EmptyTitle>ไม่พบโรงพยาบาลที่ตรงกับเงื่อนไข</EmptyTitle>
                <EmptyDescription>
                  ลองปรับคำค้นหาหรือตัวกรองกลุ่มและสถานะเพื่อแสดงรายการโรงพยาบาล
                </EmptyDescription>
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
              pageSizeOptions={[10, 15, 30, 50]}
              itemLabel="รายการ"
            />
          ) : null
        }
      />

      <HospitalDetailSheet
        hospital={selectedHospital}
        open={selectedHospital !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedHospitalId(null);
        }}
        toggling={
          selectedHospital !== null && togglingId === selectedHospital.id
        }
        onToggleActive={handleToggleActive}
        onBeforeNavigateEdit={rememberListUrl}
        onDelete={handleOpenDelete}
      />

      <HospitalCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        submitting={createMutation.isPending}
        onSubmit={handleCreateSubmit}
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
                ({deletingHospital.name_th}) ไม่สามารถลบได้
                เนื่องจากเชื่อมโยงกับคำขอ{" "}
                <span className="font-semibold text-foreground">
                  {deletingHospital.request_count}
                </span>{" "}
                รายการ กรุณาเปลี่ยนสถานะเป็น{" "}
                <span className="font-semibold text-foreground">ปิดใช้งาน</span>{" "}
                แทน
              </AlertDialogDescription>
            ) : (
              <AlertDialogDescription>
                การดำเนินการนี้จะลบ{" "}
                <span className="font-mono font-semibold text-foreground">
                  {deletingHospital?.code}
                </span>{" "}
                ({deletingHospital?.name_th}) ถาวร
                และนำออกจากขอบเขตสิทธิ์ของผู้ใช้งานทั้งหมดที่อ้างอิงไซต์นี้
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              ยกเลิก
            </AlertDialogCancel>
            {deletingHospital && deletingHospital.request_count > 0 ? (
              <Button
                render={
                  <Link
                    href={`/hospitals/${deletingHospital.id}`}
                    onClick={() => {
                      rememberListUrl();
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
  );
}
