import { Skeleton } from "@repo/ui/components/skeleton";

export function LogsTableSkeleton() {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดบันทึกการใช้งาน"
    >
      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="flex flex-wrap gap-2 border-b border-border px-5 py-3.5">
          <Skeleton className="h-8 w-full max-w-64" />
          <Skeleton className="h-8 w-44" />
        </div>
        <div className="space-y-3 p-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 py-1"
            >
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-48 flex-1" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LogDetailSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายละเอียดบันทึกการใช้งาน"
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-5 w-32" />
        </div>
      )}

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 md:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="border-b border-border px-6 py-4">
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="p-6">
          <Skeleton className="h-44 w-full" />
        </div>
      </div>
    </div>
  );
}
