"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@repo/ui/components/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled global error:", error);
  }, [error]);

  return (
    <html lang="th">
      <body className="flex min-h-svh items-center justify-center bg-background p-4 text-foreground antialiased">
        <div className="w-full max-w-md space-y-4 rounded-[var(--radius-panel)] border border-status-rejected-border bg-card p-6">
          <div className="flex items-start gap-2.5 border-l-2 border-destructive pl-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="space-y-0.5">
              <h1 className="font-heading text-lg font-semibold text-foreground">
                เกิดข้อผิดพลาดของระบบ
              </h1>
              <p className="text-xs text-muted-foreground">
                เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => reset()}>
            <RefreshCw className="mr-1.5 size-3.5" />
            ลองใหม่อีกครั้ง
          </Button>
        </div>
      </body>
    </html>
  );
}
