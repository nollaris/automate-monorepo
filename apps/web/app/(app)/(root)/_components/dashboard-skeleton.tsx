import { Skeleton } from "@repo/ui/components/skeleton";

export function DashboardSyncStatusSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดสถานะการซิงก์"
      className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      <Skeleton className="h-9 w-full rounded-[var(--radius-panel)]" />
      {[0, 1, 2].map((idx) => (
        <Skeleton key={idx} className="h-10 w-full" />
      ))}
    </div>
  );
}

export function DashboardAuditLogsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดกิจกรรมล่าสุด"
      className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4"
    >
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-4 w-16" />
      </div>
      {[0, 1, 2, 3, 4].map((idx) => (
        <Skeleton key={idx} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function DashboardTelemetrySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดภาพรวมระบบ"
      className="space-y-5"
    >
      <div className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-6 w-20" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-4 w-28" />
            </div>
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <Skeleton key={idx} className="h-11 w-full" />
            ))}
          </div>

          <div className="space-y-4 rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3 w-64" />
            </div>
            <div className="grid grid-cols-7 items-end gap-2 sm:gap-3">
              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                <Skeleton key={idx} className="h-28 w-full rounded-t-[2px]" />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-card px-5 py-4">
            <Skeleton className="h-5 w-36" />
            {[0, 1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} className="h-10 w-full" />
            ))}
          </div>
          <DashboardSyncStatusSkeleton />
        </div>
      </div>
    </div>
  );
}
