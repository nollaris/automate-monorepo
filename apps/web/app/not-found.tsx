import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";

export default function NotFound() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background p-4 text-foreground">
      <div className="w-full max-w-sm space-y-4 rounded-[var(--radius-panel)] border border-border bg-card p-6 text-left">
        <div className="border-l-2 border-primary pl-3">
          <span className="block font-mono text-xs text-muted-foreground">
            รหัสข้อผิดพลาด 404
          </span>
          <h1 className="font-heading text-lg font-semibold text-foreground">
            ไม่พบหน้าที่ต้องการ
          </h1>
        </div>
        <p className="max-w-prose text-xs leading-relaxed text-muted-foreground">
          ไม่พบหน้าเว็บที่คุณร้องขอ หรือหน้านี้อาจถูกย้ายแล้ว
          กรุณากลับไปยังหน้าภาพรวมเพื่อใช้งานต่อ
        </p>
        <Link
          href="/"
          className={buttonVariants({ variant: "default", size: "sm" })}
        >
          กลับหน้าภาพรวม
        </Link>
      </div>
    </div>
  );
}
