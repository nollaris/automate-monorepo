"use client";

import React from "react";
import Link from "next/link";
import type { HospitalSite } from "@/lib/api/hospitals";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Separator } from "@repo/ui/components/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@repo/ui/components/sheet";
import { Switch } from "@repo/ui/components/switch";
import { Clock, Link2, Pencil, Trash2, Users } from "lucide-react";
import { formatThaiDateTime } from "../_lib/hospital-meta";
import { getRefPatternRuleType } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";

interface HospitalDetailSheetProps {
  hospital: HospitalSite | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  toggling: boolean;
  onToggleActive: (hospital: HospitalSite, nextActive: boolean) => void;
  onBeforeNavigateEdit?: () => void;
  onDelete: (hospital: HospitalSite) => void;
}

export function HospitalDetailSheet({
  hospital,
  open,
  onOpenChange,
  toggling,
  onToggleActive,
  onBeforeNavigateEdit,
  onDelete,
}: HospitalDetailSheetProps) {
  const patternCount =
    (hospital?.name_patterns?.length ?? 0) +
    (hospital?.ref_no_patterns?.length ?? 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        {hospital && (
          <>
            <SheetHeader className="border-b px-5 py-4 pr-12">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono font-semibold">
                  {hospital.code}
                </Badge>
                <HospitalGroupBadge group={hospital.hospital_group} />
              </div>
              <SheetTitle className="mt-1 text-base leading-snug">
                {hospital.name_th}
              </SheetTitle>
              {hospital.name_en && (
                <SheetDescription className="text-xs">
                  {hospital.name_en}
                </SheetDescription>
              )}
            </SheetHeader>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Quick status toggle */}
              <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/25 px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-foreground">
                    สถานะการใช้งาน
                  </div>
                  <HospitalStatusIndicator isActive={hospital.is_active} />
                </div>
                <Switch
                  checked={hospital.is_active}
                  disabled={toggling}
                  aria-label={`สลับสถานะไซต์ ${hospital.code}`}
                  onCheckedChange={(checked) =>
                    onToggleActive(hospital, checked)
                  }
                />
              </div>

              {/* Site summary metrics */}
              <div className="grid grid-cols-3 divide-x rounded-lg border text-center">
                <div className="px-2 py-2.5">
                  <div className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                    <Link2 className="size-3" />
                    <span>คำขอ</span>
                  </div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums">
                    {hospital.request_count.toLocaleString("th-TH")}
                  </div>
                </div>
                <div className="px-2 py-2.5">
                  <div className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
                    <Users className="size-3" />
                    <span>ผู้ใช้งาน</span>
                  </div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums">
                    {(hospital.user_count ?? 0).toLocaleString("th-TH")}
                  </div>
                </div>
                <div className="px-2 py-2.5">
                  <div className="text-[11px] text-muted-foreground">
                    รูปแบบ
                  </div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums">
                    {patternCount}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3.5 shrink-0" />
                <span>
                  อัปเดตล่าสุด: {formatThaiDateTime(hospital.updated_at)}
                </span>
              </div>

              <Separator />

              {/* Full name patterns */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-foreground">
                    ชื่อเรียกอื่นในเอกสาร
                  </h3>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {hospital.name_patterns?.length ?? 0} รายการ
                  </span>
                </div>
                {hospital.name_patterns?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {hospital.name_patterns.map((pat) => (
                      <Badge key={pat} variant="secondary" className="text-xs">
                        {pat}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    ยังไม่ได้กำหนดชื่อเรียกอื่น
                  </p>
                )}
              </div>

              {/* Full Ref No patterns */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-foreground">
                    รูปแบบ / คำนำหน้า Ref No
                  </h3>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {hospital.ref_no_patterns?.length ?? 0} กฎ
                  </span>
                </div>
                {hospital.ref_no_patterns?.length > 0 ? (
                  <div className="space-y-1.5">
                    {hospital.ref_no_patterns.map((pat) => {
                      const ruleType = getRefPatternRuleType(pat);
                      return (
                        <div
                          key={pat}
                          className="flex items-center gap-2 rounded-md border bg-muted/20 px-2.5 py-1.5"
                        >
                          <span
                            className={
                              ruleType === "regex"
                                ? "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium bg-blue-500/15 text-blue-700 dark:text-blue-300"
                            }
                          >
                            {ruleType === "regex" ? "Regex" : "Prefix"}
                          </span>
                          <span className="min-w-0 truncate font-mono text-xs text-foreground">
                            {pat}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    ยังไม่ได้กำหนดรูปแบบ Ref No
                  </p>
                )}
              </div>

              <Separator />

              {/* Embedded Pattern & Regex Tester */}
              <HospitalPatternTester
                key={hospital.id}
                idPrefix={`sheet-tester-${hospital.id}`}
                nameTh={hospital.name_th}
                nameEn={hospital.name_en}
                namePatterns={hospital.name_patterns ?? []}
                refNoPatterns={hospital.ref_no_patterns ?? []}
              />
            </div>

            <SheetFooter className="flex-row items-center justify-between gap-2 border-t bg-muted/15 px-5 py-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(hospital)}
              >
                <Trash2 data-icon="inline-start" />
                ลบโรงพยาบาล
              </Button>
              <Button
                size="sm"
                render={
                  <Link
                    href={`/hospitals/${hospital.id}`}
                    onClick={() => onBeforeNavigateEdit?.()}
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
