"use client";

import React, { useEffect, useState } from "react";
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
import { Spinner } from "@repo/ui/components/spinner";
import { Pencil, Save } from "lucide-react";
import { formatThaiDateTime } from "../_lib/hospital-meta";
import { validateRefPattern } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";
import { PatternTagInput } from "./pattern-tag-input";

interface HospitalDetailSheetProps {
  hospital: HospitalSite | null;
  open: boolean;
  isSaving?: boolean;
  onOpenChange: (open: boolean) => void;
  onSavePatterns: (
    hospital: HospitalSite,
    patterns: { name_patterns: string[]; ref_no_patterns: string[] },
  ) => void;
  onBeforeNavigateEdit?: () => void;
}

function sameList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, idx) => item === b[idx]);
}

export function HospitalDetailSheet({
  hospital,
  open,
  isSaving = false,
  onOpenChange,
  onSavePatterns,
  onBeforeNavigateEdit,
}: HospitalDetailSheetProps) {
  const [namePatterns, setNamePatterns] = useState<string[]>([]);
  const [refNoPatterns, setRefNoPatterns] = useState<string[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hospital) return;
    setNamePatterns(hospital.name_patterns ?? []);
    setRefNoPatterns(hospital.ref_no_patterns ?? []);
    setError("");
  }, [hospital]);

  const savedNamePatterns = hospital?.name_patterns ?? [];
  const savedRefPatterns = hospital?.ref_no_patterns ?? [];
  const isDirty = Boolean(
    hospital &&
    (!sameList(namePatterns, savedNamePatterns) ||
      !sameList(refNoPatterns, savedRefPatterns)),
  );

  const handleReset = () => {
    if (!hospital) return;
    setNamePatterns(hospital.name_patterns ?? []);
    setRefNoPatterns(hospital.ref_no_patterns ?? []);
    setError("");
  };

  const handleSave = () => {
    if (!hospital) return;
    for (const pat of refNoPatterns) {
      const msg = validateRefPattern(pat);
      if (msg) {
        setError(msg);
        return;
      }
    }
    setError("");
    onSavePatterns(hospital, {
      name_patterns: namePatterns,
      ref_no_patterns: refNoPatterns,
    });
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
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
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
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

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      ชื่อเรียกอื่น
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {namePatterns.length}
                    </span>
                  </div>
                  <PatternTagInput
                    id={`sheet-name-patterns-${hospital.id}`}
                    values={namePatterns}
                    onChange={(next) => {
                      setNamePatterns(next);
                      if (error) setError("");
                    }}
                    placeholder="เช่น โรงพยาบาลพญาไท 2"
                    disabled={isSaving}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      รูปแบบ Ref No
                    </span>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {refNoPatterns.length}
                    </span>
                  </div>
                  <PatternTagInput
                    id={`sheet-ref-patterns-${hospital.id}`}
                    values={refNoPatterns}
                    onChange={(next) => {
                      setRefNoPatterns(next);
                      if (error) setError("");
                    }}
                    placeholder="เช่น ITUPT2- หรือ ^ITUPT2-\d+"
                    mono
                    showRuleType
                    disabled={isSaving}
                    validateItem={validateRefPattern}
                  />
                </div>

                {error && <p className="text-xs text-destructive">{error}</p>}
              </div>

              <Separator />

              <HospitalPatternTester
                idPrefix={`detail-sheet-${hospital.id}`}
                nameTh={hospital.name_th}
                nameEn={hospital.name_en}
                namePatterns={namePatterns}
                refNoPatterns={refNoPatterns}
              />
            </div>

            <SheetFooter className="flex-row items-center justify-between gap-2 border-t px-4 py-3">
              <Button
                variant="ghost"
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
                แก้ไขทั้งหมด
              </Button>

              <div className="flex items-center gap-2">
                {isDirty ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSaving}
                      onClick={handleReset}
                    >
                      คืนค่า
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isSaving}
                      onClick={handleSave}
                    >
                      {isSaving ? (
                        <Spinner data-icon="inline-start" />
                      ) : (
                        <Save data-icon="inline-start" />
                      )}
                      บันทึก
                    </Button>
                  </>
                ) : (
                  <SheetClose render={<Button variant="outline" size="sm" />}>
                    ปิด
                  </SheetClose>
                )}
              </div>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
