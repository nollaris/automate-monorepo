import Link from "next/link";
import { Server } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";

export default function NotFound() {
  return (
    <div className="min-h-svh w-full flex items-center justify-center p-4 bg-background text-foreground">
      <Card className="w-full max-w-sm py-0 text-left shadow-xs">
        <CardContent className="p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div>
              <span className="font-mono text-xs text-muted-foreground block">
                รหัสข้อผิดพลาด 404
              </span>
              <h1 className="text-lg font-semibold text-foreground">
                ไม่พบหน้าที่ต้องการ
              </h1>
            </div>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
            ไม่พบหน้าเว็บที่คุณร้องขอ หรือหน้านี้อาจถูกย้ายแล้ว
            กรุณากลับไปยังหน้าภาพรวมเพื่อใช้งานต่อ
          </p>
          <Link
            href="/"
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            กลับหน้าภาพรวม
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
