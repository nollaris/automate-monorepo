import { Skeleton } from "@repo/ui/components/skeleton";

export default function RequestDetailLoading() {
  return (
    <div className="space-y-4 w-full" aria-busy="true" aria-label="Loading request details">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Skeleton className="h-8 w-8" />
          <div className="space-y-1">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-3.5 w-48" />
          </div>
        </div>
        <Skeleton className="h-8 w-32" />
      </div>

      <div className="bg-card rounded-md border border-border p-4 space-y-3">
        <Skeleton className="h-4 w-48" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-36" />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-md border border-border p-4 space-y-3">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-8 w-64" />
      </div>

      <div className="bg-terminal rounded-md border border-terminal-border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-44 bg-terminal-surface" />
          <Skeleton className="h-7 w-24 bg-terminal-surface" />
        </div>
        <Skeleton className="h-48 w-full bg-terminal-surface" />
      </div>
    </div>
  );
}
