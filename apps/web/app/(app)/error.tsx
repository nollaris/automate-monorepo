"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";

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
      <Card className="w-full max-w-md py-0 shadow-xs">
        <CardContent className="p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                ไม่สามารถโหลดส่วนนี้ได้
              </h2>
              <p className="text-xs text-muted-foreground">
                {error.message || "เกิดข้อผิดพลาดที่ไม่คาดคิด"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => reset()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              ลองใหม่อีกครั้ง
            </Button>
            <Link
              href="/"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              กลับหน้าภาพรวม
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
