import { Skeleton } from "@repo/ui/components/skeleton";

export default function LogsLoading() {
  return (
    <div className="space-y-4 w-full" aria-busy="true" aria-label="Loading audit logs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-60" />
        </div>
        <Skeleton className="h-8 w-28" />
      </div>

      <div className="bg-card rounded-md border border-border p-3 flex flex-wrap gap-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-32" />
      </div>

      <div className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="px-4 py-3 flex items-center justify-between gap-4">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-48 flex-1" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}
