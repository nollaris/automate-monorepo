"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/components/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App route error:", error);
  }, [error]);

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4 rounded-[var(--radius-panel)] border border-status-rejected-border bg-card p-6">
        <div className="flex items-start gap-2.5 border-l-2 border-destructive pl-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="space-y-0.5">
            <h2 className="font-heading text-lg font-semibold text-foreground">
              ไม่สามารถโหลดส่วนนี้ได้
            </h2>
            <p className="text-xs text-muted-foreground">
              {error.message || "เกิดข้อผิดพลาดที่ไม่คาดคิด"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => reset()}>
            <RefreshCw className="mr-1.5 size-3.5" />
            ลองใหม่อีกครั้ง
          </Button>
          <Link
            href="/"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            กลับหน้าภาพรวม
          </Link>
        </div>
      </div>
    </div>
  );
}
