"use client";

import React from "react";
import Link from "next/link";
import type { UrgentRequestItem } from "@/lib/api/urgent";
import { getRequestStatusLabel } from "@/lib/display-labels";
import { URGENT_MATCH_META } from "./urgent-detail-helpers";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Check, ExternalLink, Link2, Unlink, X } from "lucide-react";

interface UrgentMatchingCardProps {
  item: UrgentRequestItem;
  canEdit: boolean;
  isConfirming: boolean;
  isRejecting: boolean;
  isUnlinking: boolean;
  onConfirmMatch: (requestId: number) => void;
  onRejectMatch: (requestId: number) => void;
  onUnlinkMatch: () => void;
}

export function UrgentMatchingCard({
  item,
  canEdit,
  isConfirming,
  isRejecting,
  isUnlinking,
  onConfirmMatch,
  onRejectMatch,
  onUnlinkMatch,
}: UrgentMatchingCardProps) {
  const matchMeta = URGENT_MATCH_META[item.match_status];

  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <Link2 className="size-4 text-primary" />
          <span>การจับคู่คำขอ Portal</span>
        </CardTitle>
        <CardAction>
          <Badge variant="outline" className={matchMeta.badgeClass}>
            {matchMeta.label}
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        {item.matched_request ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/requests/${item.matched_request.id}`}
                  className="inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline"
                >
                  {item.matched_request.ref_no}
                  <ExternalLink className="size-3" />
                </Link>
                {item.matched_request.status && (
                  <Badge variant="outline" className="text-[10px]">
                    สถานะ Portal: {getRequestStatusLabel(item.matched_request.status)}
                  </Badge>
                )}
              </div>
              <p className="text-muted-foreground">
                {[
                  item.matched_request.name_th || item.matched_request.name_en,
                  item.matched_request.employee_id,
                  item.matched_request.req_type,
                ]
                  .filter(Boolean)
                  .join(" • ") || "-"}
              </p>
            </div>

            {canEdit && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isUnlinking}
                onClick={onUnlinkMatch}
              >
                <Unlink data-icon="inline-start" />
                ยกเลิกการจับคู่
              </Button>
            )}
          </div>
        ) : item.match_candidates.length > 0 ? (
          <div className="space-y-2.5">
            {item.match_candidates.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/15 p-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/requests/${c.request_id}`}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline"
                    >
                      {c.ref_no}
                      <ExternalLink className="size-3" />
                    </Link>
                    <Badge
                      variant="secondary"
                      className="font-mono text-[10px]"
                    >
                      คะแนน {c.match_score}
                    </Badge>
                    {c.request_status && (
                      <Badge variant="outline" className="text-[10px]">
                        {getRequestStatusLabel(c.request_status)}
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    {[
                      c.name_th || c.name_en,
                      c.employee_id,
                      c.hospital_codes,
                      c.req_type,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "-"}
                  </p>
                  {c.match_reason && (
                    <p className="text-[11px] text-muted-foreground/80">
                      เหตุผล: {c.match_reason}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      disabled={isConfirming}
                      onClick={() => onConfirmMatch(c.request_id)}
                    >
                      <Check data-icon="inline-start" />
                      ยืนยัน
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={isRejecting}
                      onClick={() => onRejectMatch(c.request_id)}
                    >
                      <X data-icon="inline-start" />
                      ปฏิเสธ
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            ยังไม่มีคำขอใน Portal ที่ตรงเงื่อนไข
            ระบบจะจับคู่อัตโนมัติหลังการซิงก์รอบถัดไป
          </p>
        )}
      </CardContent>
    </Card>
  );
}
