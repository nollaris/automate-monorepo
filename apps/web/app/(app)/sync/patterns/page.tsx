import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getServerCurrentUser } from "@/lib/api/server-auth";
import { AccessDeniedCard } from "@/components/access-denied-card";
import { buttonVariants } from "@repo/ui/components/button";
import { ArrowLeft } from "lucide-react";
import { SyncPatternTester } from "./_components/sync-pattern-tester";
import SyncPatternsManagement from "./_components/sync-patterns-management";
import { SyncPatternsSkeleton } from "./_components/sync-patterns-skeleton";
import { getServerSyncPatterns } from "./_lib/sync-pattern-server-service";

export const metadata: Metadata = {
  title: "รูปแบบการซิงก์",
};

async function SyncPatternsLoader() {
  const { patterns } = await getServerSyncPatterns();
  return (
    <SyncPatternsManagement
      showHeader={false}
      showTester={false}
      initialPatterns={patterns ?? undefined}
    />
  );
}

export default async function SyncPatternsPage() {
  const user = await getServerCurrentUser();
  if (user?.role !== "admin") {
    return (
      <AccessDeniedCard description="หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น" />
    );
  }

  return (
    <div className="w-full min-w-0 space-y-4">
      <header className="min-w-0">
        <div className="flex items-center gap-2">
          <Link
            href="/sync"
            aria-label="กลับไปหน้าซิงก์ข้อมูล"
            className={buttonVariants({ variant: "ghost", size: "icon-xs" })}
          >
            <ArrowLeft className="size-4" />
          </Link>
          <h1 className="text-lg font-semibold text-foreground">
            รูปแบบการซิงก์ (Sync Patterns)
          </h1>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          จัดการ pattern ที่ใช้คัดกรอง ดึงข้อมูล และจับคู่ในระบบซิงก์ (เก็บในฐานข้อมูลทั้งหมด ไม่มีค่า hardcode)
        </p>
      </header>

      <SyncPatternTester />

      <Suspense fallback={<SyncPatternsSkeleton />}>
        <SyncPatternsLoader />
      </Suspense>
    </div>
  );
}
