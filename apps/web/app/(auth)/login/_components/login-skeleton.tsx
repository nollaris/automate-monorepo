import { Skeleton } from "@repo/ui/components/skeleton";

export function LoginSkeleton() {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="กำลังโหลดฟอร์มเข้าสู่ระบบ"
    >
      <div className="space-y-1.5 border-l-2 border-border pl-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3.5 w-44" />
      </div>

      <div className="rounded-[var(--radius-panel)] border border-border bg-card p-6">
        <div className="mb-5 space-y-1.5 border-b border-border pb-4">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-3.5 w-48" />
        </div>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="grid gap-1.5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-9 w-full" />
          </div>
          <Skeleton className="mt-1 h-9 w-full" />
        </div>
      </div>

      <Skeleton className="h-3.5 w-64" />
    </div>
  );
}
