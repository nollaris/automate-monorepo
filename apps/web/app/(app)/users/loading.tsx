import { Skeleton } from "@repo/ui/components/skeleton";

export default function UsersLoading() {
  return (
    <div
      className="space-y-4 w-full"
      aria-busy="true"
      aria-label="Loading IAM directory"
    >
      {/* Header skeleton */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-3.5 w-64" />
        </div>
        <Skeleton className="h-8 w-24 shrink-0" />
      </div>

      {/* Count strip skeleton */}
      <div className="bg-card rounded-md border border-border px-4 py-2.5 flex flex-wrap items-center gap-4">
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-3.5 w-16" />
        <Skeleton className="h-3.5 w-28" />
      </div>

      {/* Filter toolbar skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <Skeleton className="h-8 w-full sm:w-64" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-8 w-32" />
        </div>
      </div>

      {/* Table rows skeleton */}
      <div className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="px-4 py-3 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Skeleton className="h-4 w-6 shrink-0" />
              <Skeleton className="h-4 w-28 shrink-0" />
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
