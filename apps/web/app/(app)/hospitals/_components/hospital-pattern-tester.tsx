"use client";

import React, { useMemo, useState } from "react";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { CheckCircle2, FlaskConical, XCircle } from "lucide-react";
import {
  testHospitalNameMatch,
  testRefNoMatch,
} from "../_lib/hospital-patterns";

interface HospitalPatternTesterProps {
  nameTh?: string | null;
  nameEn?: string | null;
  namePatterns: string[];
  refNoPatterns: string[];
  idPrefix?: string;
}

export function HospitalPatternTester({
  nameTh,
  nameEn,
  namePatterns,
  refNoPatterns,
  idPrefix = "pattern-tester",
}: HospitalPatternTesterProps) {
  const [sampleName, setSampleName] = useState("");
  const [sampleRef, setSampleRef] = useState("");

  const nameResult = useMemo(
    () =>
      testHospitalNameMatch(sampleName, {
        nameTh,
        nameEn,
        patterns: namePatterns,
      }),
    [sampleName, nameTh, nameEn, namePatterns],
  );

  const refResult = useMemo(
    () => testRefNoMatch(sampleRef, refNoPatterns),
    [sampleRef, refNoPatterns],
  );

  const matchTypeLabel =
    nameResult.matchType === "name_th"
      ? "ชื่อภาษาไทย"
      : nameResult.matchType === "name_en"
        ? "ชื่อภาษาอังกฤษ"
        : "ชื่อเรียกอื่น";

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <FlaskConical className="size-3.5 shrink-0" />
        <span>ทดสอบการจับคู่เอกสารแบบจำลองฝั่ง Client (ไม่บันทึกข้อมูล)</span>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-name`} className="text-xs">
          ทดสอบชื่อโรงพยาบาล
        </Label>
        <Input
          id={`${idPrefix}-name`}
          value={sampleName}
          onChange={(e) => setSampleName(e.target.value)}
          placeholder="เช่น โรงพยาบาลพญาไท 2"
          className="h-8 text-xs"
        />
        {sampleName.trim() !== "" && (
          <div
            className={
              nameResult.matched
                ? "flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-800 dark:text-emerald-200"
                : "flex items-start gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
            }
          >
            {nameResult.matched ? (
              <>
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  ตรงกับ <span className="font-medium">{matchTypeLabel}</span>:{" "}
                  <span className="font-medium">{nameResult.matchedBy}</span>
                </span>
              </>
            ) : (
              <>
                <XCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>ไม่ตรงกับชื่อหรือรูปแบบชื่อเรียกอื่นที่ตั้งไว้</span>
              </>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-ref`} className="text-xs">
          ทดสอบเลข Ref No
        </Label>
        <Input
          id={`${idPrefix}-ref`}
          value={sampleRef}
          onChange={(e) => setSampleRef(e.target.value)}
          placeholder="เช่น ITUPT2-20260001"
          className="h-8 font-mono text-xs"
        />
        {sampleRef.trim() !== "" && (
          <div
            className={
              refResult.error
                ? "flex items-start gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
                : refResult.matched
                  ? "flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-800 dark:text-emerald-200"
                  : "flex items-start gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
            }
          >
            {refResult.error ? (
              <>
                <XCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>{refResult.error}</span>
              </>
            ) : refResult.matched ? (
              <>
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  ตรงกับกฎ{" "}
                  <span className="rounded px-1 py-0.5 text-[10px] font-medium bg-background/70">
                    {refResult.ruleType === "regex" ? "Regex" : "Prefix"}
                  </span>{" "}
                  <span className="font-mono font-medium">
                    {refResult.matchedPattern}
                  </span>
                </span>
              </>
            ) : (
              <>
                <XCircle className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {refNoPatterns.length === 0
                    ? "ยังไม่ได้ตั้งค่ารูปแบบ Ref No"
                    : "ไม่ตรงกับรูปแบบ Ref No ที่ตั้งไว้"}
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
