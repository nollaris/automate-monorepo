import { Skeleton } from "@repo/ui/components/skeleton";

export function DashboardControlsSkeleton() {
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-busy="true"
      aria-label="Loading dashboard controls"
    >
      <Skeleton className="h-8 w-52" />
      <Skeleton className="h-8 w-24" />
      <Skeleton className="h-8 w-32" />
    </div>
  );
}

export function DashboardOperationsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading operations rail"
      className="flex h-full flex-col justify-between rounded-xl border border-border bg-card p-5 space-y-4"
    >
      <div className="space-y-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-14 w-full rounded-lg" />
      </div>
      <div className="space-y-2.5">
        <Skeleton className="h-4 w-40" />
        {[0, 1, 2, 3].map((idx) => (
          <Skeleton key={idx} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}

export function DashboardTelemetrySkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading dashboard telemetry"
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 space-y-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-2.5 w-full rounded-full" />
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
        <div className="lg:col-span-7 rounded-xl border border-border bg-card p-5 space-y-4">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 rounded-xl border border-border bg-card p-5 space-y-3">
          <Skeleton className="h-4 w-36" />
          {[0, 1, 2, 3, 4].map((idx) => (
            <Skeleton key={idx} className="h-8 w-full" />
          ))}
        </div>
        <div className="lg:col-span-7">
          <DashboardOperationsSkeleton />
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 space-y-3">
        <Skeleton className="h-4 w-44" />
        {[0, 1, 2, 3, 4].map((idx) => (
          <Skeleton key={idx} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div
      className="w-full space-y-5"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <DashboardControlsSkeleton />
      </div>

      <DashboardTelemetrySkeleton />
    </div>
  );
}
