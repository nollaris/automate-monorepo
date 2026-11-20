import { Skeleton } from "@repo/ui/components/skeleton";

export default function SyncLoading() {
  return (
    <div
      className="space-y-4 w-full"
      aria-busy="true"
      aria-label="Loading portal sync"
    >
      {/* Header skeleton */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <Skeleton className="h-4 w-16" />
      </div>

      {/* Scope & Credentials card skeleton */}
      <div className="bg-card rounded-md border border-border p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
        <div className="lg:col-span-6 space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="grid grid-cols-2 gap-2.5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="flex justify-end">
            <Skeleton className="h-8 w-44" />
          </div>
        </div>
      </div>

      {/* Collapsed monitor bar skeleton */}
      <div className="bg-card rounded-md border border-border px-4 py-2.5 flex items-center justify-between">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-6 w-20" />
      </div>

      {/* History table skeleton */}
      <div className="bg-card rounded-md border border-border overflow-hidden divide-y divide-border/70">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="px-4 py-2.5 flex items-center justify-between gap-4"
          >
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36 flex-1" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
