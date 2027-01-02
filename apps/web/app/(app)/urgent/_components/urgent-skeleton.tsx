import { Skeleton } from "@repo/ui/components/skeleton";

export function UrgentQueueSkeleton({
  showHeader = true,
  showActions = true,
}: {
  showHeader?: boolean;
  showActions?: boolean;
}) {
  return (
    <div
      className="w-full space-y-5"
      aria-busy="true"
      aria-label="กำลังโหลดรายการงานเร่งด่วน"
    >
      {showHeader ? (
        <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="h-3.5 w-full max-w-80" />
          </div>
          {showActions && (
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-24" />
              <Skeleton className="h-8 w-28" />
            </div>
          )}
        </div>
      ) : (
        showActions && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
          </div>
        )
      )}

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

        <div className="space-y-3 overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card p-4">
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

export function UrgentFormSkeleton() {
  return (
    <div
      className="space-y-5 rounded-[var(--radius-panel)] border border-border bg-card p-6"
      aria-busy="true"
      aria-label="กำลังโหลดฟอร์มงานเร่งด่วน"
    >
      <Skeleton className="h-4 w-72 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
      <Skeleton className="h-24 w-full" />
      <div className="flex justify-end gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-32" />
      </div>
    </div>
  );
}

export function UrgentDetailSkeleton() {
  return (
    <div
      className="w-full space-y-5"
      aria-busy="true"
      aria-label="กำลังโหลดรายละเอียดงานเร่งด่วน"
    >
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-5 w-24 rounded-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-20" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-4 w-32" />
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <Skeleton className="h-5 w-52" />
            </div>
            <div className="space-y-3 p-6">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
              <Skeleton className="h-11 w-full" />
            </div>
          </div>

          <Skeleton className="h-48 w-full rounded-[var(--radius-panel)]" />
        </div>

        <div className="space-y-4 lg:col-span-4">
          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <Skeleton className="h-5 w-28" />
            </div>
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-4 w-28" />
                </div>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <Skeleton className="h-5 w-28" />
            </div>
            <div className="space-y-3 p-5">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </div>

          <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
            <div className="border-b border-border px-5 py-3.5">
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="p-5">
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
