import { Skeleton } from "@repo/ui/components/skeleton";

export function DashboardSyncStatusSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดสถานะการซิงก์"
      className="rounded-xl border border-border bg-card px-6 py-4"
    >
      <Skeleton className="h-4 w-52" />
    </div>
  );
}

export function DashboardTelemetrySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="กำลังโหลดภาพรวมระบบ"
      className="space-y-6"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-xl border border-border bg-card px-6 py-5"
          >
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-3 w-32" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3 rounded-xl border border-border bg-card px-6 py-5">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <Skeleton key={idx} className="h-11 w-full" />
          ))}
        </div>

        <div className="space-y-4">
          <div className="space-y-3 rounded-xl border border-border bg-card px-6 py-5">
            <Skeleton className="h-5 w-32" />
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

export function DashboardSkeleton() {
  return (
    <div
      className="w-full min-w-0 space-y-6"
      aria-busy="true"
      aria-label="กำลังโหลดหน้าภาพรวมระบบ"
    >
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-56" />
      </div>

      <DashboardTelemetrySkeleton />
    </div>
  );
}
