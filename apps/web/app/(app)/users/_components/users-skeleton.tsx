import { Skeleton } from "@repo/ui/components/skeleton";

export function UsersManagementSkeleton({
  showHeader = true,
  showActions = true,
}: {
  showHeader?: boolean;
  showActions?: boolean;
}) {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายชื่อผู้ใช้งาน"
    >
      {showHeader ? (
        <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3.5 w-full max-w-64" />
          </div>
          {showActions && <Skeleton className="h-8 w-24 shrink-0" />}
        </div>
      ) : (
        showActions && (
          <div className="flex justify-end">
            <Skeleton className="h-8 w-24 shrink-0" />
          </div>
        )
      )}

      <div className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-6 w-14" />
          </div>
        ))}
      </div>

      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <Skeleton className="h-8 w-full sm:w-64" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>

      <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 py-1">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-4 w-6 shrink-0" />
              <Skeleton className="h-4 w-28 shrink-0" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CreateUserSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดฟอร์มเพิ่มผู้ใช้งาน"
    >
      {showHeader && <Skeleton className="h-8 w-32" />}

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-full max-w-64" />
        </div>
        <div className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

export function EditUserSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดฟอร์มแก้ไขผู้ใช้งาน"
    >
      {showHeader && <Skeleton className="h-8 w-32" />}

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3.5 w-full max-w-64" />
        </div>
        <div className="space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}
