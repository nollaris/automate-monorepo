"use client";

import React, { useState, useCallback, useMemo, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import {
  parsePositiveIntParam,
  readSearchParam,
  replaceUrlQuery,
  writeSearchParam,
} from "@/lib/url-state";
import { saveListReturnUrl } from "@/lib/list-return-url";
import { useAuth } from "@/providers/auth-provider";
import { userService } from "@/lib/api/users";
import { userKeys } from "@/lib/query-keys";
import type { User } from "@/types/domain";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTablePagination } from "@/components/data-table-pagination";
import { DataTableShell } from "@/components/data-table-shell";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { SearchInput } from "@/components/search-input";
import { SummaryStrip } from "@/components/summary-strip";
import { Button } from "@repo/ui/components/button";
import {
  DataTableToolbar,
  DataTableViewOptions,
  type ColumnFiltersState,
  type PaginationState,
} from "@repo/ui/components/data-table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { StatusToast } from "@/components/status-toast";
import { getUserColumns, USER_COLUMN_LABELS } from "./columns";
import { ResetPasswordModal } from "./reset-password-modal";
import { Search, UserPlus, Users } from "lucide-react";

type RoleFilter = "all" | "admin" | "operator" | "audit";
type StatusFilter = "all" | "active" | "disabled";

const VALID_ROLE_FILTERS: readonly RoleFilter[] = [
  "all",
  "admin",
  "operator",
  "audit",
];
const VALID_STATUS_FILTERS: readonly StatusFilter[] = [
  "all",
  "active",
  "disabled",
];
const VALID_USER_LIMITS = [10, 20, 50] as const;

function buildUsersSearchParams(options: {
  pageIndex: number;
  pageSize: number;
  search: string;
  roleFilter: RoleFilter;
  statusFilter: StatusFilter;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (options.pageIndex > 0) params.set("page", String(options.pageIndex + 1));
  if (options.pageSize !== 10) params.set("limit", String(options.pageSize));
  writeSearchParam(params, options.search);
  if (options.roleFilter !== "all") params.set("role", options.roleFilter);
  if (options.statusFilter !== "all")
    params.set("status", options.statusFilter);
  return params;
}

interface UsersManagementProps {
  showHeader?: boolean;
  showActions?: boolean;
  initialUsers?: User[];
}

export default function UsersPage({
  showHeader = true,
  showActions = true,
  initialUsers,
}: UsersManagementProps = {}) {
  const { user: currentUser } = useAuth();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState(() => readSearchParam(searchParams));
  const [roleFilter, setRoleFilter] = useState<RoleFilter>(() => {
    const raw = searchParams.get("role");
    return raw && (VALID_ROLE_FILTERS as readonly string[]).includes(raw)
      ? (raw as RoleFilter)
      : "all";
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(() => {
    const raw = searchParams.get("status");
    return raw && (VALID_STATUS_FILTERS as readonly string[]).includes(raw)
      ? (raw as StatusFilter)
      : "all";
  });
  const [pagination, setPagination] = useState<PaginationState>(() => {
    const urlPage = parsePositiveIntParam(searchParams.get("page"), 1);
    const parsedLimit = Number(searchParams.get("limit"));
    const pageSize = (VALID_USER_LIMITS as readonly number[]).includes(
      parsedLimit,
    )
      ? parsedLimit
      : 10;
    return { pageIndex: urlPage - 1, pageSize };
  });

  const [debouncedSearch] = useDebounce(search, 300);

  useEffect(() => {
    const params = buildUsersSearchParams({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      search: debouncedSearch,
      roleFilter,
      statusFilter,
    });
    replaceUrlQuery("/users", params);
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    debouncedSearch,
    roleFilter,
    statusFilter,
  ]);

  const flushAndSaveReturnUrl = useCallback(() => {
    const params = buildUsersSearchParams({
      pageIndex: pagination.pageIndex,
      pageSize: pagination.pageSize,
      search,
      roleFilter,
      statusFilter,
    });
    const currentListUrl = replaceUrlQuery("/users", params);
    saveListReturnUrl("/users", currentListUrl);
  }, [
    pagination.pageIndex,
    pagination.pageSize,
    search,
    roleFilter,
    statusFilter,
  ]);

  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [actionError, setActionError] = useState("");

  const usersQuery = useQuery({
    queryKey: userKeys.list(),
    queryFn: () => userService.listUsers(),
    initialData: initialUsers ? { users: initialUsers } : undefined,
  });

  const users = usersQuery.data?.users ?? [];
  const loading = usersQuery.isLoading;

  const stats = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let mustChangePassword = 0;
    for (const u of users) {
      if (u.is_active) active += 1;
      else disabled += 1;
      if (u.must_change_password) mustChangePassword += 1;
    }
    return {
      total: users.length,
      active,
      disabled,
      mustChangePassword,
    };
  }, [users]);

  const columnFilters = useMemo<ColumnFiltersState>(() => {
    const filters: ColumnFiltersState = [];
    if (roleFilter !== "all") {
      filters.push({ id: "role", value: roleFilter });
    }
    if (statusFilter !== "all") {
      filters.push({ id: "is_active", value: statusFilter });
    }
    return filters;
  }, [roleFilter, statusFilter]);

  const hasActiveFilters =
    search.trim() !== "" || roleFilter !== "all" || statusFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setRoleFilter("all");
    setStatusFilter("all");
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  };

  const resetPasswordMutation = useMutation({
    mutationFn: ({
      userId,
      payload,
    }: {
      userId: number;
      payload: Parameters<typeof userService.resetPassword>[1];
    }) => userService.resetPassword(userId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
  });

  const deleteUserMutation = useMutation({
    mutationFn: (userId: number) => userService.deleteUser(userId),
    onSuccess: (_res, userId) => {
      setDeletingUser(null);
      setActionError("");
      queryClient.setQueryData<{ users: User[] }>(userKeys.list(), (prev) =>
        prev ? { users: prev.users.filter((u) => u.id !== userId) } : prev,
      );
      queryClient.invalidateQueries({ queryKey: userKeys.all });
    },
    onError: (err: unknown) => {
      setActionError(
        err instanceof Error ? err.message : "ไม่สามารถลบบัญชีผู้ใช้ได้",
      );
    },
  });

  const handleResetPassword = async (
    userId: number,
    payload: Parameters<typeof userService.resetPassword>[1],
  ) => {
    await resetPasswordMutation.mutateAsync({ userId, payload });
  };

  const requestDeleteUser = useCallback(
    (userToDelete: User) => {
      if (userToDelete.id === currentUser?.id) {
        setActionError("ไม่สามารถลบบัญชีของตัวเองได้");
        return;
      }
      setActionError("");
      setDeletingUser(userToDelete);
    },
    [currentUser?.id],
  );

  const confirmDeleteUser = () => {
    if (!deletingUser) return;
    deleteUserMutation.mutate(deletingUser.id);
  };

  const columns = useMemo(
    () =>
      getUserColumns({
        currentUserId: currentUser?.id,
        onResetPassword: setResettingUser,
        onDelete: requestDeleteUser,
      }),
    [currentUser?.id, requestDeleteUser],
  );

  return (
    <div className="w-full space-y-4">
      {showHeader ? (
        <PageHeader
          title="จัดการผู้ใช้งาน"
          description="จัดการสิทธิ์ผู้ใช้งานระดับเจ้าหน้าที่ปฏิบัติการ ผู้ตรวจสอบ และผู้ดูแลระบบ"
          actions={
            showActions ? (
              <Button
                size="sm"
                nativeButton={false}
                render={
                  <Link href="/users/new" onClick={flushAndSaveReturnUrl} />
                }
                className="shrink-0"
              >
                <UserPlus data-icon="inline-start" />
                <span>เพิ่มผู้ใช้งาน</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        showActions && (
          <div className="flex justify-end">
            <Button
              size="sm"
              nativeButton={false}
              render={<Link href="/users/new" onClick={flushAndSaveReturnUrl} />}
              className="shrink-0"
            >
              <UserPlus data-icon="inline-start" />
              <span>เพิ่มผู้ใช้งาน</span>
            </Button>
          </div>
        )
      )}

      {!loading && (
        <SummaryStrip
          items={[
            { key: "total", label: "บัญชีทั้งหมด", value: stats.total },
            {
              key: "active",
              label: "ใช้งานอยู่",
              value: stats.active,
              tone: "done",
            },
            {
              key: "disabled",
              label: "ปิดใช้งาน",
              value: stats.disabled,
              tone: "neutral",
            },
            {
              key: "must-change",
              label: "ต้องเปลี่ยนรหัสผ่าน",
              value: stats.mustChangePassword,
              tone: stats.mustChangePassword > 0 ? "pending" : "neutral",
            },
          ]}
        />
      )}

      {(usersQuery.isError || actionError) && (
        <StatusToast
          tone="error"
          message={
            actionError ||
            (usersQuery.error instanceof Error
              ? usersQuery.error.message
              : "ไม่สามารถโหลดข้อมูลผู้ใช้งานได้")
          }
          onClose={actionError ? () => setActionError("") : undefined}
        />
      )}

      <div
        onClickCapture={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest("a[href^='/users/']")) {
            flushAndSaveReturnUrl();
          }
        }}
      >
        <DataTableShell
          columns={columns}
          data={users}
          isLoading={loading}
          loadingRows={5}
          getRowId={(u) => String(u.id)}
          globalFilter={search}
          onGlobalFilterChange={(next) => {
            setSearch(next);
            setPagination((prev) => ({ ...prev, pageIndex: 0 }));
          }}
          columnFilters={columnFilters}
          pagination={pagination}
          onPaginationChange={setPagination}
          autoResetPageIndex={false}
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
                  columnLabels={USER_COLUMN_LABELS}
                  label="คอลัมน์"
                />
              }
            >
              <SearchInput
                containerClassName="sm:w-72"
                value={search}
                onChange={(next) => {
                  setSearch(next);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
                placeholder="ค้นหาชื่อผู้ใช้หรือชื่อ-นามสกุล..."
                aria-label="ค้นหาชื่อผู้ใช้หรือชื่อ-นามสกุล"
              />

              <Select
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as StatusFilter);
                  setPagination((prev) => ({ ...prev, pageIndex: 0 }));
                }}
              >
                <SelectTrigger aria-label="กรองตามสถานะบัญชี" className="w-35">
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
                  <SelectItem value="disabled">ปิดใช้งาน</SelectItem>
                </SelectContent>
              </Select>
            </DataTableToolbar>
          )}
          emptyState={
            users.length === 0 ? (
              <EmptyState
                icon={<Users />}
                title="ยังไม่มีบัญชีผู้ใช้งาน"
                description="สร้างบัญชีเจ้าหน้าที่ปฏิบัติการ ผู้ตรวจสอบ หรือผู้ดูแลระบบ เพื่อกำหนดสิทธิ์เข้าใช้งาน"
                action={
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <Link href="/users/new" onClick={flushAndSaveReturnUrl} />
                    }
                  >
                    <UserPlus data-icon="inline-start" />
                    <span>เพิ่มผู้ใช้งาน</span>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Search />}
                title="ไม่พบบัญชีที่ตรงเงื่อนไข"
                description="ลองปรับคำค้นหาหรือตัวกรองสถานะเพื่อดูรายการผู้ใช้งาน"
                action={
                  hasActiveFilters ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={clearFilters}
                    >
                      ล้างตัวกรอง
                    </Button>
                  ) : undefined
                }
              />
            )
          }
          footer={(table) =>
            table.getFilteredRowModel().rows.length > 0 ? (
              <DataTablePagination
                table={table}
                pageSizeOptions={[10, 20, 50]}
                itemLabel="บัญชี"
              />
            ) : null
          }
        />
      </div>

      <ResetPasswordModal
        isOpen={!!resettingUser}
        onClose={() => setResettingUser(null)}
        user={resettingUser}
        onSubmit={handleResetPassword}
      />

      <ConfirmDialog
        open={!!deletingUser}
        onOpenChange={(open) => {
          if (!open) setDeletingUser(null);
        }}
        title="ยืนยันการลบบัญชีผู้ใช้งาน"
        description={
          <>
            ระบบจะลบบัญชีผู้ใช้งาน 1 รายการ (
            <span className="font-mono font-semibold text-foreground">
              {deletingUser?.username}
            </span>
            ) รวมถึงสิทธิ์โรงพยาบาลที่ผูกไว้อย่างถาวร และเซสชัน
            ที่ใช้งานอยู่จะถูกยกเลิกทันที
          </>
        }
        confirmLabel="ลบบัญชี"
        loadingLabel="กำลังลบ..."
        isLoading={deleteUserMutation.isPending}
        onConfirm={confirmDeleteUser}
      />
    </div>
  );
}
