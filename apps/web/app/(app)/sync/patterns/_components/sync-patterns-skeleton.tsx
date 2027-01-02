import { Skeleton } from "@repo/ui/components/skeleton";

export function SyncPatternsSkeleton() {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายการรูปแบบการซิงก์"
    >
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Skeleton className="h-8 w-28" />
      </div>

      <div className="flex items-stretch divide-x divide-border overflow-hidden border-y border-border bg-card">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex-1 space-y-2 px-4 py-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-6 w-16" />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-full sm:w-64" />
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-8 w-36" />
      </div>

      <div className="space-y-3 overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-1.5"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-40 flex-1" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-5 w-10 rounded-full" />
            <Skeleton className="h-6 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}
