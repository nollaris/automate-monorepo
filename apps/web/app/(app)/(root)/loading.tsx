import { Skeleton } from "@repo/ui/components/skeleton";

export default function DashboardLoading() {
  return (
    <div className="space-y-4 w-full" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-3.5 w-64" />
      </div>

      {/* One-line count strip skeleton */}
      <div className="bg-card rounded-md border border-border px-4 py-3 flex flex-wrap items-center gap-4">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-28" />
      </div>

      {/* Queue table skeleton */}
      <div className="bg-card rounded-md border border-border overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="divide-y divide-border/70">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="px-4 py-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <Skeleton className="h-4 w-24 shrink-0" />
                <Skeleton className="h-4 w-44" />
              </div>
              <Skeleton className="h-4 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
