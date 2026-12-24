"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { useAuth } from "@/providers/auth-provider";
import {
  urgentService,
  type UrgentMatchStatus,
  type UrgentRequestItem,
  type UrgentStatus,
} from "@/lib/api/urgent";
import { urgentKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { StatusToast } from "@/components/status-toast";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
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
import { Spinner } from "@repo/ui/components/spinner";
import { Inbox, Link2, Plus, RefreshCw, Search, Trash2, Upload } from "lucide-react";

const STATUS_LABEL: Record<UrgentStatus, string> = {
  pending: "รอดำเนินการ",
  in_progress: "กำลังดำเนินการ",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก",
};

const MATCH_LABEL: Record<UrgentMatchStatus, string> = {
  unmatched: "ยังไม่จับคู่",
  needs_review: "รอตรวจสอบจับคู่",
  matched: "จับคู่แล้ว",
};

export default function UrgentQueue() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | UrgentStatus>("all");
  const [matchFilter, setMatchFilter] = useState<"all" | UrgentMatchStatus>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<UrgentRequestItem | null>(null);

  const [debouncedSearch] = useDebounce(search, 300);

  const queryParams = useMemo(
    () => ({
      page,
      limit: 20,
      q: debouncedSearch,
      status: statusFilter,
      match_status: matchFilter,
    }),
    [page, debouncedSearch, statusFilter, matchFilter],
  );

  const { data, isLoading, isError, error } = useQuery({
    queryKey: urgentKeys.list(queryParams),
    queryFn: ({ signal }) => urgentService.list({ ...queryParams, signal }),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const runMatchMutation = useMutation({
    mutationFn: () => urgentService.runMatching(),
    onSuccess: (res) => {
      setNotice(
        `ตรวจจับคู่แล้ว ${res.checked} รายการ (จับคู่อัตโนมัติ ${res.auto_matched}, รอตรวจสอบ ${res.needs_review})`,
      );
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (item: UrgentRequestItem) => urgentService.delete(item.id),
    onSuccess: (_msg, item) => {
      setDeletingItem(null);
      setNotice(`ลบรายการ ${item.urgent_code} เรียบร้อยแล้ว`);
      if (records.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      }
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      queryClient.removeQueries({ queryKey: urgentKeys.detail(item.id) });
    },
    onError: () => {
      setDeletingItem(null);
    },
  });

  const records = data?.data ?? [];
  const meta = data?.meta ?? { page: 1, limit: 20, total: 0, total_pages: 1 };

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-foreground">งานเร่งด่วน</h1>
          <p className="text-xs text-muted-foreground">
            คำขอเร่งด่วนที่ยังไม่มีเลขที่คำขอใน Portal สามารถอัปโหลด PDF และจับคู่ย้อนหลังหลังซิงก์ได้
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={runMatchMutation.isPending}
              onClick={() => runMatchMutation.mutate()}
            >
              {runMatchMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              <span>รันจับคู่</span>
            </Button>
          )}
          {canEdit && (
            <>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/urgent/new" />}
              >
                <Plus data-icon="inline-start" />
                <span>กรอกเอง</span>
              </Button>
              <Button
                size="sm"
                nativeButton={false}
                render={<Link href="/urgent/upload" />}
              >
                <Upload data-icon="inline-start" />
                <span>อัปโหลด PDF</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <StatusToast
          tone="success"
          message={notice}
          onClose={() => setNotice(null)}
        />
      )}
      {(isError || runMatchMutation.error || deleteMutation.error) && (
        <StatusToast
          tone="error"
          message={
            (error instanceof Error ? error.message : "") ||
            runMatchMutation.error?.message ||
            deleteMutation.error?.message ||
            "เกิดข้อผิดพลาด"
          }
          onClose={() => {
            runMatchMutation.reset();
            deleteMutation.reset();
          }}
        />
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหารหัส, Request ID, ชื่อ, รหัสพนักงาน..."
            className="h-8 pl-8 text-xs"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(val) => {
            if (val) {
              setStatusFilter(val as "all" | UrgentStatus);
              setPage(1);
            }
          }}
        >
          <SelectTrigger className="h-8 w-40 text-xs">
            <SelectValue>
              {statusFilter === "all" ? "สถานะทั้งหมด" : STATUS_LABEL[statusFilter]}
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
            if (val) {
              setMatchFilter(val as "all" | UrgentMatchStatus);
              setPage(1);
            }
          }}
        >
          <SelectTrigger className="h-8 w-44 text-xs">
            <SelectValue>
              {matchFilter === "all" ? "การจับคู่ทั้งหมด" : MATCH_LABEL[matchFilter]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">การจับคู่ทั้งหมด</SelectItem>
            <SelectItem value="unmatched">ยังไม่จับคู่</SelectItem>
            <SelectItem value="needs_review">รอตรวจสอบจับคู่</SelectItem>
            <SelectItem value="matched">จับคู่แล้ว</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {isLoading ? (
          <div className="flex items-center justify-center py-14 text-xs text-muted-foreground">
            <Spinner className="mr-2 size-4" />
            กำลังโหลดรายการงานเร่งด่วน...
          </div>
        ) : records.length === 0 ? (
          <Empty className="py-14">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Inbox />
              </EmptyMedia>
              <EmptyTitle>ยังไม่มีงานเร่งด่วน</EmptyTitle>
              <EmptyDescription>
                กดปุ่ม &quot;อัปโหลด PDF&quot; หรือ &quot;กรอกเอง&quot; เพื่อสร้างรายการใหม่
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                  <th className="px-4 py-3 font-medium">รหัส / ชื่อ</th>
                  <th className="px-4 py-3 font-medium">รหัสพนักงาน</th>
                  <th className="px-4 py-3 font-medium">โรงพยาบาล</th>
                  <th className="px-4 py-3 font-medium">สถานะ</th>
                  <th className="px-4 py-3 font-medium">ผู้รับผิดชอบ</th>
                  <th className="px-4 py-3 font-medium">วันที่</th>
                  {isAdmin && (
                    <th className="px-4 py-3 text-right font-medium">จัดการ</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {records.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => router.push(`/urgent/${item.id}`)}
                    className="cursor-pointer transition-colors hover:bg-muted/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {item.urgent_code}
                        </p>
                        {item.request_id && (
                          <Badge
                            variant="outline"
                            className="font-mono text-[10px]"
                          >
                            {item.request_id}
                          </Badge>
                        )}
                      </div>
                      <p className="font-semibold text-foreground">
                        {item.name_th || item.name_en || "-"}
                      </p>
                      {item.name_th && item.name_en && (
                        <p className="text-[11px] text-muted-foreground">
                          {item.name_en}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-foreground">
                      {item.employee_id || "-"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {item.hospitals.length > 0 ? (
                          item.hospitals.map((h) => (
                            <Badge key={h.id} variant="outline" className="text-[10px]">
                              {h.code}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            item.status === "completed"
                              ? "default"
                              : item.status === "cancelled"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {STATUS_LABEL[item.status]}
                        </Badge>
                        {item.match_status === "matched" && (
                          <Badge
                            variant="outline"
                            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          >
                            <Link2 className="mr-1 size-3" />
                            {MATCH_LABEL[item.match_status]}
                          </Badge>
                        )}
                        {item.matched_request?.status === "completed" &&
                          item.status !== "completed" && (
                            <Badge
                              variant="outline"
                              className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                            >
                              ดำเนินการใน Portal แล้ว
                            </Badge>
                          )}
                        {item.match_status === "needs_review" && (
                          <Badge
                            variant="outline"
                            className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                          >
                            {MATCH_LABEL[item.match_status]}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {item.assignees.length > 0
                        ? item.assignees.map((a) => a.username).join(", ")
                        : "ยังไม่มอบหมาย"}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums text-muted-foreground">
                      {formatThaiDateTime(item.created_at)}
                    </td>
                    {isAdmin && (
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`ลบรายการ ${item.urgent_code}`}
                          title={`ลบรายการ ${item.urgent_code}`}
                          disabled={
                            deleteMutation.isPending &&
                            deleteMutation.variables?.id === item.id
                          }
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingItem(item);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {meta.total_pages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span>
              ทั้งหมด {meta.total} รายการ (หน้า {meta.page}/{meta.total_pages})
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ก่อนหน้า
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={page >= meta.total_pages}
                onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
              >
                ถัดไป
              </Button>
            </div>
          </div>
        )}
      </div>

      <AlertDialog
        open={deletingItem !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) {
            setDeletingItem(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ยืนยันการลบงานเร่งด่วน</AlertDialogTitle>
            <AlertDialogDescription>
              ต้องการลบรายการ{" "}
              <span className="font-mono font-semibold text-foreground">
                {deletingItem?.urgent_code}
              </span>
              {deletingItem?.name_th || deletingItem?.name_en
                ? ` (${deletingItem?.name_th || deletingItem?.name_en})`
                : ""}{" "}
              แบบถาวรหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              ยกเลิก
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={() =>
                deletingItem && deleteMutation.mutate(deletingItem)
              }
            >
              {deleteMutation.isPending ? "กำลังลบ..." : "ลบรายการ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
