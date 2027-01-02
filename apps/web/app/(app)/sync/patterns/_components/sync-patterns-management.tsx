"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth-provider";
import {
  syncPatternService,
  type SyncPatternItem,
} from "@/lib/api/sync-patterns";
import { syncPatternKeys } from "@/lib/query-keys";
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
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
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
import { Switch } from "@repo/ui/components/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@repo/ui/components/table";
import { StatusToast } from "@/components/status-toast";
import { formatThaiDateTime } from "@/lib/date";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import {
  getPatternTypeLabel,
  isRequiredPatternType,
  PATTERN_TYPE_META,
} from "../_lib/sync-pattern-meta";
import { SyncPatternDialog } from "./sync-pattern-dialog";
import { SyncPatternTester } from "./sync-pattern-tester";

const VALID_PAGE_SIZES = [10, 15, 30, 50] as const;

export default function SyncPatternsManagement() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all",
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState<number>(15);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SyncPatternItem | null>(null);
  const [deleting, setDeleting] = useState<SyncPatternItem | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const patternsQuery = useQuery({
    queryKey: syncPatternKeys.list(),
    queryFn: () => syncPatternService.listPatterns(),
    enabled: isAdmin,
  });

  const patterns = useMemo(
    () => patternsQuery.data ?? [],
    [patternsQuery.data],
  );

  const stats = useMemo(() => {
    let active = 0;
    const types = new Set<string>();
    for (const p of patterns) {
      if (p.is_active) active += 1;
      types.add(p.pattern_type);
    }
    return {
      total: patterns.length,
      active,
      inactive: patterns.length - active,
      typeCount: types.size,
    };
  }, [patterns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patterns.filter((p) => {
      if (typeFilter !== "all" && p.pattern_type !== typeFilter) return false;
      if (statusFilter === "active" && !p.is_active) return false;
      if (statusFilter === "inactive" && p.is_active) return false;
      if (!q) return true;
      return [
        p.pattern_type,
        getPatternTypeLabel(p.pattern_type),
        p.pattern_value,
        p.match_mode,
        p.target_value ?? "",
        p.description ?? "",
        p.updated_by_username ?? "",
      ].some((v) => v.toLowerCase().includes(q));
    });
  }, [patterns, search, typeFilter, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePageIndex = Math.min(pageIndex, pageCount - 1);
  const pageStart = safePageIndex * pageSize;
  const pageEnd = Math.min(pageStart + pageSize, filtered.length);
  const paginatedRows = useMemo(
    () => filtered.slice(pageStart, pageEnd),
    [filtered, pageStart, pageEnd],
  );

  const toggleMutation = useMutation({
    mutationFn: ({
      item,
      nextActive,
    }: {
      item: SyncPatternItem;
      nextActive: boolean;
    }) =>
      syncPatternService.updatePattern(item.id, {
        pattern_type: item.pattern_type,
        pattern_value: item.pattern_value,
        match_mode: item.match_mode,
        target_value: item.target_value,
        description: item.description,
        sort_order: item.sort_order,
        is_active: nextActive,
      }),
    onMutate: ({ item }) => {
      setTogglingId(item.id);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: syncPatternKeys.all });
      toast.success(
        updated.is_active
          ? `เปิดใช้งาน "${updated.pattern_value}" แล้ว`
          : `ปิดใช้งาน "${updated.pattern_value}" แล้ว`,
      );
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถเปลี่ยนสถานะได้",
      );
    },
    onSettled: () => {
      setTogglingId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => syncPatternService.deletePattern(id),
    onSuccess: () => {
      const targetVal = deleting?.pattern_value;
      setDeleting(null);
      queryClient.invalidateQueries({ queryKey: syncPatternKeys.all });
      toast.success(
        targetVal ? `ลบ "${targetVal}" แล้ว` : "ลบรูปแบบการซิงก์แล้ว",
      );
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถลบรูปแบบการซิงก์ได้",
      );
      setDeleting(null);
    },
  });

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

  const errorMessage = patternsQuery.isError
    ? patternsQuery.error instanceof Error
      ? patternsQuery.error.message
      : "ไม่สามารถโหลดข้อมูลรูปแบบการซิงก์ได้"
    : "";

  const hasActiveFilters =
    search.trim() !== "" || typeFilter !== "all" || statusFilter !== "all";

  return (
    <div className="w-full min-w-0 space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              nativeButton={false}
              render={<Link href="/sync" aria-label="กลับไปหน้าซิงก์ข้อมูล" />}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <h1 className="text-lg font-semibold text-foreground">
              รูปแบบการซิงก์ (Sync Patterns)
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            จัดการ pattern ที่ใช้คัดกรอง ดึงข้อมูล และจับคู่ในระบบซิงก์ (เก็บในฐานข้อมูลทั้งหมด ไม่มีค่า hardcode)
          </p>
        </div>

        <Button
          size="sm"
          className="shrink-0"
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          <Plus data-icon="inline-start" />
          <span>เพิ่ม Pattern</span>
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">ทั้งหมด</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.total.toLocaleString("th-TH")}
            </CardTitle>
            <CardAction>
              <Tags className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">เปิดใช้งาน</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.active.toLocaleString("th-TH")}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                / {stats.total}
              </span>
            </CardTitle>
            <CardAction>
              <CheckCircle2 className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>
        <Card size="sm">
          <CardHeader>
            <CardDescription className="text-xs">จำนวนประเภท</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">
              {stats.typeCount.toLocaleString("th-TH")}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                / {PATTERN_TYPE_META.length}
              </span>
            </CardTitle>
            <CardAction>
              <Tags className="size-4 text-muted-foreground" />
            </CardAction>
          </CardHeader>
        </Card>
      </div>

      {errorMessage && <StatusToast tone="error" message={errorMessage} />}

      <SyncPatternTester />

      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="w-full sm:w-64">
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPageIndex(0);
            }}
            placeholder="ค้นหาค่า ประเภท เป้าหมาย..."
            aria-label="ค้นหารูปแบบการซิงก์"
          />
          {search && (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                onClick={() => {
                  setSearch("");
                  setPageIndex(0);
                }}
                aria-label="ล้างคำค้นหา"
              >
                <X />
              </InputGroupButton>
            </InputGroupAddon>
          )}
        </InputGroup>

        <Select
          value={typeFilter}
          onValueChange={(v) => {
            setTypeFilter(v ?? "all");
            setPageIndex(0);
          }}
        >
          <SelectTrigger aria-label="กรองตามประเภท" className="min-w-44">
            <SelectValue>
              {typeFilter === "all"
                ? "ประเภททั้งหมด"
                : getPatternTypeLabel(typeFilter)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ประเภททั้งหมด</SelectItem>
            {PATTERN_TYPE_META.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter((v ?? "all") as "all" | "active" | "inactive");
            setPageIndex(0);
          }}
        >
          <SelectTrigger aria-label="กรองตามสถานะ" className="min-w-32">
            <SelectValue>
              {statusFilter === "all"
                ? "สถานะทั้งหมด"
                : statusFilter === "active"
                  ? "เปิดใช้งาน"
                  : "ปิดใช้งาน"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">สถานะทั้งหมด</SelectItem>
            <SelectItem value="active">เปิดใช้งาน</SelectItem>
            <SelectItem value="inactive">ปิดใช้งาน</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              setTypeFilter("all");
              setStatusFilter("all");
              setPageIndex(0);
            }}
          >
            <X data-icon="inline-start" />
            ล้างตัวกรอง
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">ลำดับ</TableHead>
              <TableHead>ประเภท</TableHead>
              <TableHead>ค่า Pattern</TableHead>
              <TableHead className="w-24">วิธี Match</TableHead>
              <TableHead>ค่าปลายทาง</TableHead>
              <TableHead className="w-24">สถานะ</TableHead>
              <TableHead>ผู้แก้ / เวลาแก้</TableHead>
              <TableHead className="w-24 text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patternsQuery.isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  กำลังโหลดข้อมูล...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10">
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Search />
                      </EmptyMedia>
                      <EmptyTitle>ไม่พบรายการ Pattern</EmptyTitle>
                      <EmptyDescription>
                        ลองปรับคำค้นหาหรือตัวกรอง หรือเพิ่ม Pattern ใหม่
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-mono text-xs tabular-nums">
                    {item.sort_order}
                  </TableCell>
                  <TableCell className="text-xs">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">
                        {getPatternTypeLabel(item.pattern_type)}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {item.pattern_type}
                        {isRequiredPatternType(item.pattern_type) && (
                          <span className="ml-1 text-amber-600 dark:text-amber-400">
                            (จำเป็น)
                          </span>
                        )}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                      {item.pattern_value}
                    </code>
                    {item.description && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {item.match_mode}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {item.target_value ? (
                      <Badge variant="secondary" className="text-[10px]">
                        {item.target_value}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={item.is_active}
                      disabled={togglingId === item.id}
                      onCheckedChange={(checked) =>
                        toggleMutation.mutate({ item, nextActive: checked })
                      }
                      aria-label={`เปิดหรือปิด ${item.pattern_value}`}
                    />
                  </TableCell>
                  <TableCell className="text-[11px] text-muted-foreground">
                    <div>{item.updated_by_username || "system"}</div>
                    {item.updated_at && (
                      <div className="font-mono text-[10px]">
                        {formatThaiDateTime(item.updated_at)}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => {
                          setEditing(item);
                          setDialogOpen(true);
                        }}
                        aria-label={`แก้ไข ${item.pattern_value}`}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => setDeleting(item)}
                        aria-label={`ลบ ${item.pattern_value}`}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        {!patternsQuery.isLoading && filtered.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground tabular-nums">
              แสดง {(pageStart + 1).toLocaleString("th-TH")}–
              {pageEnd.toLocaleString("th-TH")} จาก{" "}
              {filtered.length.toLocaleString("th-TH")} รายการ
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  ต่อหน้า
                </span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(val) => {
                    const nextSize = Number(val);
                    if (!Number.isNaN(nextSize) && nextSize > 0) {
                      setPageSize(nextSize);
                      setPageIndex(0);
                    }
                  }}
                >
                  <SelectTrigger
                    aria-label="จำนวนรายการต่อหน้า"
                    className="h-8 w-20 text-xs"
                  >
                    <SelectValue>{String(pageSize)}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {VALID_PAGE_SIZES.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1">
                <span className="mr-2 text-xs text-muted-foreground tabular-nums">
                  หน้า {safePageIndex + 1} / {pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  onClick={() => setPageIndex(0)}
                  disabled={safePageIndex <= 0}
                  aria-label="หน้าแรก"
                >
                  <ChevronsLeft className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  onClick={() => setPageIndex(Math.max(0, safePageIndex - 1))}
                  disabled={safePageIndex <= 0}
                  aria-label="หน้าก่อนหน้า"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  onClick={() =>
                    setPageIndex(Math.min(pageCount - 1, safePageIndex + 1))
                  }
                  disabled={safePageIndex >= pageCount - 1}
                  aria-label="หน้าถัดไป"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  onClick={() => setPageIndex(pageCount - 1)}
                  disabled={safePageIndex >= pageCount - 1}
                  aria-label="หน้าสุดท้าย"
                >
                  <ChevronsRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>

      <SyncPatternDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
      />

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(next) => {
          if (!next && !deleteMutation.isPending) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบ Pattern</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบรูปแบบ &quot;{deleting?.pattern_value}&quot; ({deleting?.pattern_type})
              ใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              ยกเลิก
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.id)}
            >
              {deleteMutation.isPending ? "กำลังลบ..." : "ยืนยันลบ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
