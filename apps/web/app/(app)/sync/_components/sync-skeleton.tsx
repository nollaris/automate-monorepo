import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

export function PortalSyncSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดหน้าซิงก์ข้อมูล"
    >
      {showHeader ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-3.5 w-full max-w-72" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-8 w-28" />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} size="sm">
            <CardHeader>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-1 h-6 w-32" />
              <Skeleton className="mt-1 h-3 w-28" />
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-3 py-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="flex items-center justify-between gap-4 py-1"
            >
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-36 flex-1" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function SyncControlsSkeleton() {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดสถานะการซิงก์"
    >
      <div className="flex items-center justify-end gap-2">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-28" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} size="sm">
            <CardHeader>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="mt-1 h-6 w-32" />
              <Skeleton className="mt-1 h-3 w-28" />
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SyncHistorySkeleton() {
  return (
    <Card aria-busy="true" aria-label="กำลังโหลดประวัติการซิงก์">
      <CardContent className="space-y-3 py-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 py-1"
          >
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-36 flex-1" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function SyncDetailSkeleton({
  showHeader = true,
}: {
  showHeader?: boolean;
}) {
  return (
    <div
      className="w-full min-w-0 space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดรายละเอียดงานซิงก์"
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
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-5 w-36" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-44 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}
