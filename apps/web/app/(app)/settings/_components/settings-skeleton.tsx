import { Card, CardContent, CardHeader } from "@repo/ui/components/card";
import { Skeleton } from "@repo/ui/components/skeleton";

export function AdminSettingsSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดการตั้งค่าผู้ดูแลระบบ"
    >
      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-48" />
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-32" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3.5 w-52" />
        </CardHeader>
        <CardContent className="space-y-3 pt-4">
          <Skeleton className="h-9 w-full max-w-md" />
          <Skeleton className="h-9 w-32" />
        </CardContent>
      </Card>
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div
      className="w-full space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดการตั้งค่า"
    >
      <div className="space-y-1.5">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3.5 w-full max-w-72" />
      </div>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3.5 w-40" />
        </CardHeader>
        <CardContent className="grid gap-4 pt-4 sm:grid-cols-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-48" />
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-32" />
        </CardContent>
      </Card>
    </div>
  );
}
