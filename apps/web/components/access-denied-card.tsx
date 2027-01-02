import Link from "next/link";
import { buttonVariants } from "@repo/ui/components/button";
import { ShieldAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";

interface AccessDeniedCardProps {
  title?: string;
  description?: string;
}

export function AccessDeniedCard({
  title = "ไม่มีสิทธิ์เข้าถึง",
  description = "หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น",
}: AccessDeniedCardProps) {
  return (
    <div className="mx-auto my-12 w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-card">
      <EmptyState
        icon={<ShieldAlert />}
        title={title}
        description={description}
        action={
          <Link href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            กลับหน้าแดชบอร์ด
          </Link>
        }
      />
    </div>
  );
}
