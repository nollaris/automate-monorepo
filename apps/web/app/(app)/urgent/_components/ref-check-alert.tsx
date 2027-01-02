"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { urgentService } from "@/lib/api/urgent";
import { getRequestStatusLabel } from "@/lib/display-labels";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

interface RefCheckAlertProps {
  refNo: string;
  excludeUrgentId?: number;
}

export function RefCheckAlert({ refNo, excludeUrgentId }: RefCheckAlertProps) {
  const [debounced] = useDebounce(refNo.trim(), 400);

  const { data } = useQuery({
    queryKey: ["urgent-ref-check", debounced, excludeUrgentId ?? null],
    queryFn: ({ signal }) =>
      urgentService.checkRefNo(debounced, excludeUrgentId, signal),
    enabled: debounced.length >= 3,
    staleTime: 15_000,
  });

  if (!debounced || !data || !data.found || !data.request) {
    return null;
  }

  const req = data.request;

  if (data.already_completed) {
    return (
      <div className="flex items-start gap-2 rounded-[var(--radius-panel)] border border-status-pending-border bg-status-pending-soft p-2.5 text-xs text-status-pending">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-0.5">
          <p className="font-semibold">
            แจ้งเตือน: เลขที่คำขอ{" "}
            <Link
              href={`/requests/${req.id}`}
              className="font-mono underline hover:opacity-80"
            >
              {req.ref_no}
            </Link>{" "}
            ดำเนินการเสร็จสิ้นแล้วใน Portal
          </p>
          <p className="flex flex-wrap gap-x-3">
            <span>ผู้ขอ: {req.name_th || req.name_en || "-"}</span>
            <span>รหัสพนักงาน: {req.employee_id || "-"}</span>
            {data.already_matched_urgent_code && (
              <span>ผูกกับงานเร่งด่วน {data.already_matched_urgent_code} แล้ว</span>
            )}
          </p>
        </div>
      </div>
    );
  }

  if (data.already_matched_urgent_code) {
    return (
      <div className="flex items-start gap-2 rounded-[var(--radius-panel)] border border-status-pending-border bg-status-pending-soft p-2.5 text-xs text-status-pending">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-0.5">
          <p className="font-semibold">
            แจ้งเตือน: เลขที่คำขอ{" "}
            <Link
              href={`/requests/${req.id}`}
              className="font-mono underline hover:opacity-80"
            >
              {req.ref_no}
            </Link>{" "}
            ถูกจับคู่กับงานเร่งด่วน {data.already_matched_urgent_code} ไปแล้ว
          </p>
          <p>สถานะใน Portal: {getRequestStatusLabel(req.status)}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 rounded-[var(--radius-panel)] border border-status-done-border bg-status-done-soft p-2.5 text-xs text-status-done">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          พบเลขที่คำขอ{" "}
          <Link
            href={`/requests/${req.id}`}
            className="font-mono underline hover:opacity-80"
          >
            {req.ref_no}
          </Link>{" "}
          ใน Portal แล้ว (สถานะ: {getRequestStatusLabel(req.status)})
        </p>
        <p className="inline-flex items-center gap-1">
          <Info className="size-3 shrink-0" />
          เมื่อบันทึก ระบบจะจับคู่เชื่อมโยงกับคำขอนี้ให้อัตโนมัติ
        </p>
      </div>
    </div>
  );
}
