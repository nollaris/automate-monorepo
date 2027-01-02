import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { ShieldAlert } from "lucide-react";

interface AccessDeniedCardProps {
  title?: string;
  description?: string;
}

export function AccessDeniedCard({
  title = "ไม่มีสิทธิ์เข้าถึง",
  description = "หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น",
}: AccessDeniedCardProps) {
  return (
    <Card className="mx-auto my-12 max-w-md">
      <CardContent>
        <Empty className="py-8">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>{title}</EmptyTitle>
            <EmptyDescription>{description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </CardContent>
    </Card>
  );
}
