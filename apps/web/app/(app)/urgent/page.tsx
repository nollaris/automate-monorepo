import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { buttonVariants } from "@repo/ui/components/button";
import { Plus, Upload } from "lucide-react";
import { RunMatchButton } from "./_components/run-match-button";
import UrgentQueue from "./_components/urgent-queue";
import { UrgentQueueSkeleton } from "./_components/urgent-skeleton";
import { getServerUrgentQueue } from "./_lib/urgent-server-service";

export const metadata: Metadata = {
  title: "งานเร่งด่วน",
};

function readSingle(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

async function UrgentLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, sp] = await Promise.all([getServerCurrentUser(), searchParams]);
  const isOperator = user?.role === "operator";
  const rawPage = Number(readSingle(sp.page));
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const q = readSingle(sp.q) ?? readSingle(sp.search) ?? "";
  const status = readSingle(sp.status) ?? "all";
  const match_status = readSingle(sp.match_status) ?? "all";
  const hospital = readSingle(sp.hospital) ?? "all";
  const assignee = isOperator ? undefined : (readSingle(sp.assignee) ?? "all");

  const initial = await getServerUrgentQueue({
    page,
    limit: 20,
    q,
    status,
    match_status,
    hospital,
    assignee,
  });

  return (
    <UrgentQueue
      showHeader={false}
      showActions={false}
      initialData={initial.list ?? undefined}
      initialFilters={initial.filters ?? undefined}
      initialParams={{
        page,
        limit: 20,
        q,
        status,
        match_status,
        hospital,
        assignee,
      }}
    />
  );
}

export default async function UrgentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getServerCurrentUser();
  const isAdmin = user?.role === "admin";
  const canEdit = isAdmin || user?.role === "operator";

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-foreground">งานเร่งด่วน</h1>
          <p className="text-xs text-muted-foreground">
            คำขอเร่งด่วนที่ยังไม่มีเลขที่คำขอใน Portal สามารถอัปโหลด PDF
            และจับคู่ย้อนหลังหลังซิงก์ได้
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isAdmin && <RunMatchButton />}
          {canEdit && (
            <>
              <Link
                href="/urgent/new"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                <Plus data-icon="inline-start" />
                <span>กรอกเอง</span>
              </Link>
              <Link
                href="/urgent/upload"
                className={buttonVariants({ size: "sm" })}
              >
                <Upload data-icon="inline-start" />
                <span>อัปโหลด PDF</span>
              </Link>
            </>
          )}
        </div>
      </header>

      <Suspense
        fallback={
          <UrgentQueueSkeleton showHeader={false} showActions={false} />
        }
      >
        <UrgentLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
