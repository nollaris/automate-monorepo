import { Skeleton } from "@repo/ui/components/skeleton";

export function AdminSettingsSkeleton() {
  return (
    <div
      className="space-y-4"
      aria-busy="true"
      aria-label="กำลังโหลดการตั้งค่าผู้ดูแลระบบ"
    >
      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-48" />
        </div>
        <div className="space-y-4 p-6">
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3.5 w-52" />
        </div>
        <div className="space-y-3 p-6">
          <Skeleton className="h-9 w-full max-w-md" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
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
      <div className="space-y-1.5 border-b border-border pb-4">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3.5 w-full max-w-72" />
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-3.5 w-40" />
        </div>
        <div className="grid gap-4 p-6 sm:grid-cols-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1.5 border-b border-border px-6 py-4">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-48" />
        </div>
        <div className="space-y-4 p-6">
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-full max-w-lg" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
    </div>
  );
}
