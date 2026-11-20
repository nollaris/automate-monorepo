import { Skeleton } from "@repo/ui/components/skeleton";

export default function SettingsLoading() {
  return (
    <div className="space-y-4 w-full max-w-4xl" aria-busy="true" aria-label="Loading settings">
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-3.5 w-64" />
      </div>

      <div className="bg-card rounded-md border border-border p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>

      <div className="bg-card rounded-md border border-border divide-y divide-border">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between gap-4 border-l-2 border-l-destructive">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-64" />
            </div>
            <Skeleton className="h-8 w-28 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
