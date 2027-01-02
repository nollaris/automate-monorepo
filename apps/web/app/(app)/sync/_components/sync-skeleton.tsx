import { Skeleton } from "@repo/ui/components/skeleton";

export function PortalSyncSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดหน้าซิงก์ข้อมูล"
    >
      {showHeader ? (
        <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-full max-w-72" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
      )}

      <div className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>

      <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card p-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-1"
          >
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36 flex-1" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SyncControlsSkeleton() {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดสถานะการซิงก์"
    >
      <div className="flex items-center justify-end gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-28" />
      </div>

      <div className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-5 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function SyncHistorySkeleton() {
  return (
    <div
      className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card p-4"
      aria-busy="true"
      aria-label="กำลังโหลดประวัติการซิงก์"
    >
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-1">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-36 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

export function SyncDetailSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายละเอียดงานซิงก์"
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-5 w-32" />
        </div>
      )}

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 md:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="p-6">
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    </div>
  );
}
