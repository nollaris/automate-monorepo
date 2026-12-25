import { Skeleton } from "@repo/ui/components/skeleton";

export function UrgentQueueSkeleton() {
  return (
    <div
      className="w-full space-y-5"
      aria-busy="true"
      aria-label="Loading urgent queue"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="h-3.5 w-full max-w-80" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-full sm:w-64" />
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-8 w-44" />
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-8 w-44" />
          </div>
          <Skeleton className="h-8 w-20 shrink-0" />
        </div>

        <div className="overflow-hidden rounded-md border border-border bg-card p-4 space-y-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 py-1.5"
            >
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-48 flex-1" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
