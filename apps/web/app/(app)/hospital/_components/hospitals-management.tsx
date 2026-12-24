"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
  type HospitalSite,
} from "@/lib/api/hospitals";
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
import {
  Building2,
  CheckCircle2,
  FileSearch,
  Link2,
  Plus,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  getHospitalColumns,
  GROUP_LABELS,
  HOSPITAL_COLUMN_LABELS,
} from "./columns";
import { HospitalFormDialog } from "./hospital-form-dialog";

type GroupFilter = "all" | HospitalGroup;
type StatusFilter = "all" | "active" | "inactive";

export default function HospitalsManagement() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingHospital, setEditingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [deletingHospital, setDeletingHospital] = useState<HospitalSite | null>(
    null,
  );
  const [actionError, setActionError] = useState("");

  const isAdmin = currentUser?.role === "admin";

  const hospitalsQuery = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    enabled: isAdmin,
  });

  const hospitals = hospitalsQuery.data?.hospitals ?? [];
  const loading = hospitalsQuery.isLoading;

  const stats = useMemo(() => {
    let active = 0;
    let withPatterns = 0;
    let totalRequests = 0;
    for (const h of hospitals) {
      if (h.is_active) active += 1;
      if (
        (h.name_patterns?.length ?? 0) > 0 ||
        (h.ref_no_patterns?.length ?? 0) > 0
      ) {
        withPatterns += 1;
      }
      totalRequests += h.request_count || 0;
    }
    return {
      total: hospitals.length,
      active,
      withPatterns,
      totalRequests,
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

  const invalidateHospitalCaches = () => {
    queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
    queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
  };

  const createMutation = useMutation({
    mutationFn: (payload: HospitalPayload) =>
      hospitalService.createHospital(payload),
    onSuccess: () => {
      setFormOpen(false);
      setEditingHospital(null);
      setActionError("");
      invalidateHospitalCaches();
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: HospitalPayload }) =>
      hospitalService.updateHospital(id, payload),
    onSuccess: () => {
      setFormOpen(false);
      setEditingHospital(null);
      setActionError("");
      invalidateHospitalCaches();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => hospitalService.deleteHospital(id),
    onSuccess: (_res, id) => {
      setDeletingHospital(null);
      setActionError("");
      queryClient.setQueryData<{ hospitals: HospitalSite[] }>(
        hospitalKeys.list(),
        (prev) =>
          prev
            ? { hospitals: prev.hospitals.filter((h) => h.id !== id) }
            : prev,
      );
      invalidateHospitalCaches();
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลโรงพยาบาลได้",
      );
      setDeletingHospital(null);
    },
  });

  const handleOpenCreate = () => {
    setActionError("");
    setEditingHospital(null);
    setFormOpen(true);
  };

  const handleOpenEdit = useCallback((hospital: HospitalSite) => {
    setActionError("");
    setEditingHospital(hospital);
    setFormOpen(true);
  }, []);

  const handleOpenDelete = useCallback((hospital: HospitalSite) => {
    setActionError("");
    setDeletingHospital(hospital);
  }, []);

  const handleFormSubmit = async (payload: HospitalPayload) => {
    if (editingHospital) {
      await updateMutation.mutateAsync({ id: editingHospital.id, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
  };

  const columns = useMemo(
    () =>
      getHospitalColumns({
        onEdit: handleOpenEdit,
        onDelete: handleOpenDelete,
      }),
    [handleOpenEdit, handleOpenDelete],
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
            จัดการชื่อโรงพยาบาลและรูปแบบการจับคู่เอกสาร (ชื่อเรียกอื่นและกฎ Ref
            No) โดยปิดการสร้างไซต์อัตโนมัติ
          </p>
        </div>
        <Button size="sm" onClick={handleOpenCreate} className="shrink-0">
          <Plus data-icon="inline-start" />
          <span>เพิ่มโรงพยาบาล</span>
        </Button>
      </div>

      {!loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card size="sm">
            <CardHeader>
              <CardDescription>ไซต์ทั้งหมด</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.total}
              </CardTitle>
              <CardAction>
                <Building2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>ใช้งานอยู่</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.active}
              </CardTitle>
              <CardAction>
                <CheckCircle2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>ตั้งค่ารูปแบบแล้ว</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.withPatterns}
              </CardTitle>
              <CardAction>
                <FileSearch className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardDescription>คำขอที่เชื่อมโยง</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums">
                {stats.totalRequests}
              </CardTitle>
              <CardAction>
                <Link2 className="size-4 text-muted-foreground" />
              </CardAction>
            </CardHeader>
          </Card>
        </div>
      )}

      {(hospitalsQuery.isError || actionError) && (
        <StatusToast
          tone="error"
          message={
            actionError ||
            (hospitalsQuery.error instanceof Error
              ? hospitalsQuery.error.message
              : "ไม่สามารถโหลดข้อมูลโรงพยาบาลได้")
          }
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <DataTable
        columns={columns}
        data={filteredHospitals}
        isLoading={loading}
        loadingRows={6}
        getRowId={(h) => String(h.id)}
        columnFilters={columnFilters}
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
              value={groupFilter}
              onValueChange={(val) => setGroupFilter(val as GroupFilter)}
            >
              <SelectTrigger aria-label="กรองตามกลุ่ม" className="min-w-36">
                <SelectValue>
                  {groupFilter === "all"
                    ? "กลุ่มทั้งหมด"
                    : (GROUP_LABELS[groupFilter] ?? groupFilter)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">กลุ่มทั้งหมด</SelectItem>
                <SelectItem value="phyathai">Phyathai</SelectItem>
                <SelectItem value="paolo">Paolo</SelectItem>
                <SelectItem value="prasit">Prasit</SelectItem>
                <SelectItem value="other">อื่นๆ</SelectItem>
              </SelectContent>
            </Select>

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
              <Button size="sm" onClick={handleOpenCreate}>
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

      <HospitalFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        hospital={editingHospital}
        submitting={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleFormSubmit}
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
                รายการ กรุณาแก้ไขข้อมูลและเปลี่ยนสถานะเป็น{" "}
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
                type="button"
                onClick={() => {
                  const target = deletingHospital;
                  setDeletingHospital(null);
                  handleOpenEdit(target);
                }}
              >
                แก้ไขข้อมูล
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
