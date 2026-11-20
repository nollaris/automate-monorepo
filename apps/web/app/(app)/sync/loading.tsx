import { Skeleton } from "@repo/ui/components/skeleton";

export default function SyncLoading() {
  return (
    <div className="space-y-4 w-full" aria-busy="true" aria-label="Loading portal sync">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3.5 w-64" />
        </div>
        <Skeleton className="h-8 w-32" />
      </div>

      <div className="bg-card rounded-md border border-border p-4 space-y-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-2 w-full" />
      </div>

      <div className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="px-4 py-3 flex items-center justify-between gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40 flex-1" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}
