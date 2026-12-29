"use client";

import React from "react";
import Link from "next/link";
import type { HospitalSite } from "@/lib/api/hospitals";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Separator } from "@repo/ui/components/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/sheet";
import { Pencil } from "lucide-react";
import { formatThaiDateTime } from "../_lib/hospital-meta";
import { getRefPatternRuleType } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";

interface HospitalDetailSheetProps {
  hospital: HospitalSite | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBeforeNavigateEdit?: () => void;
}

export function HospitalDetailSheet({
  hospital,
  open,
  onOpenChange,
  onBeforeNavigateEdit,
}: HospitalDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        {hospital && (
          <>
            <SheetHeader className="border-b px-4 py-3.5 pr-12">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono font-semibold">
                  {hospital.code}
                </Badge>
                <HospitalGroupBadge group={hospital.hospital_group} />
                <HospitalStatusIndicator isActive={hospital.is_active} />
              </div>
              <SheetTitle className="mt-1.5 text-base font-semibold">
                {hospital.name_th}
              </SheetTitle>
              <SheetDescription className="text-xs">
                {hospital.name_en || "-"}
              </SheetDescription>
            </SheetHeader>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">ID</dt>
                  <dd className="mt-0.5 font-mono font-medium text-foreground">
                    #{hospital.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">รหัสไซต์</dt>
                  <dd className="mt-0.5 font-mono font-medium text-foreground">
                    {hospital.code}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">คำขอ</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                    {hospital.request_count.toLocaleString("th-TH")} รายการ
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ผู้ใช้งาน</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-foreground">
                    {(hospital.user_count ?? 0).toLocaleString("th-TH")} คน
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">สร้างเมื่อ</dt>
                  <dd className="mt-0.5 text-foreground">
                    {formatThaiDateTime(hospital.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">อัปเดตล่าสุด</dt>
                  <dd className="mt-0.5 text-foreground">
                    {formatThaiDateTime(hospital.updated_at)}
                  </dd>
                </div>
              </dl>

              <Separator />

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    ชื่อเรียกอื่น
                  </span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {hospital.name_patterns?.length ?? 0}
                  </span>
                </div>
                {hospital.name_patterns && hospital.name_patterns.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {hospital.name_patterns.map((pat) => (
                      <Badge key={pat} variant="secondary" className="text-xs">
                        {pat}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">-</p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    รูปแบบ Ref No
                  </span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {hospital.ref_no_patterns?.length ?? 0}
                  </span>
                </div>
                {hospital.ref_no_patterns &&
                hospital.ref_no_patterns.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {hospital.ref_no_patterns.map((pat) => {
                      const ruleType = getRefPatternRuleType(pat);
                      return (
                        <Badge
                          key={pat}
                          variant="secondary"
                          className="gap-1.5 font-mono text-xs"
                        >
                          <span
                            className={
                              ruleType === "regex"
                                ? "rounded bg-amber-500/15 px-1 font-sans text-[10px] font-medium text-amber-700 dark:text-amber-300"
                                : "rounded bg-blue-500/15 px-1 font-sans text-[10px] font-medium text-blue-700 dark:text-blue-300"
                            }
                          >
                            {ruleType === "regex" ? "Regex" : "คำนำหน้า"}
                          </span>
                          <span>{pat}</span>
                        </Badge>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">-</p>
                )}
              </div>

              <Separator />

              <HospitalPatternTester
                idPrefix={`detail-sheet-${hospital.id}`}
                nameTh={hospital.name_th}
                nameEn={hospital.name_en}
                namePatterns={hospital.name_patterns ?? []}
                refNoPatterns={hospital.ref_no_patterns ?? []}
              />
            </div>

            <SheetFooter className="flex-row items-center justify-end gap-2 border-t px-4 py-3">
              <SheetClose render={<Button variant="outline" size="sm" />}>
                ปิด
              </SheetClose>
              <Button
                size="sm"
                nativeButton={false}
                render={
                  <Link
                    href={`/hospitals/${hospital.id}`}
                    onClick={() => {
                      onBeforeNavigateEdit?.();
                      onOpenChange(false);
                    }}
                  />
                }
              >
                <Pencil data-icon="inline-start" />
                แก้ไขข้อมูล
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
