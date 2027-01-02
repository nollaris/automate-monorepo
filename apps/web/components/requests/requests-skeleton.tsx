import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

export function RequestsQueueSkeleton({
  mode = "pending",
  showHeader = true,
  showActions = true,
}: {
  mode?: "pending" | "history";
  showHeader?: boolean;
  showActions?: boolean;
}) {
  const isHistory = mode === "history";

  return (
    <div
      className="w-full space-y-5"
      aria-busy="true"
      aria-label={isHistory ? "กำลังโหลดประวัติคำขอ" : "กำลังโหลดคิวคำขอ"}
    >
      {showHeader ? (
        <div className="flex flex-col gap-4 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-3.5 w-full max-w-72" />
          </div>
          {showActions && (
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-24" />
              {!isHistory && (
                <>
                  <Skeleton className="h-8 w-24" />
                  <Skeleton className="h-8 w-28" />
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        showActions && (
          <div className="flex items-center justify-end gap-2">
            <Skeleton className="h-8 w-24" />
            {!isHistory && (
              <>
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-8 w-28" />
              </>
            )}
          </div>
        )
      )}

      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-full max-w-64" />
            <Skeleton className="h-8 w-52" />
            {isHistory && <Skeleton className="h-8 w-44" />}
          </div>
          <div className="flex items-center gap-2">
            {!isHistory && <Skeleton className="h-8 w-36" />}
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
        {!isHistory && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-7 w-16 rounded-md" />
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-44" />
              <Skeleton className="h-8 w-36" />
            </div>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-md border border-border bg-card p-4 space-y-3">
        {Array.from({ length: 8 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-1.5"
          >
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-48 flex-1" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function RequestDetailSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายละเอียดคำขอ"
    >
      {showHeader && (
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-5 w-32" />
        </div>
      )}

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-32" />
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-4 w-44" />
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-5 w-44" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-44 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export function RequestAuditTrailSkeleton() {
  return (
    <Card
      className="w-full gap-0 overflow-hidden py-0"
      aria-busy="true"
      aria-label="กำลังโหลดประวัติสถานะ"
    >
      <div className="flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-5 w-7 rounded-full" />
        </div>
        <Skeleton className="size-4" />
      </div>
      <CardContent className="space-y-3 border-t border-border p-4 sm:p-5">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3">
            <Skeleton className="mt-1 size-2.5 shrink-0 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
