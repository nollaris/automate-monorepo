"use client";

import React, { useEffect, useState } from "react";
import type { HospitalGroup, HospitalPayload } from "@/lib/api/hospitals";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Switch } from "@repo/ui/components/switch";
import { ChevronDown, ChevronUp, FlaskConical } from "lucide-react";
import { GROUP_OPTIONS, getGroupLabel } from "../_lib/hospital-meta";
import { validateRefPattern } from "../_lib/hospital-patterns";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { PatternTagInput } from "./pattern-tag-input";

interface HospitalCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  submitting: boolean;
  onSubmit: (payload: HospitalPayload) => Promise<void>;
}

export function HospitalCreateDialog({
  open,
  onOpenChange,
  submitting,
  onSubmit,
}: HospitalCreateDialogProps) {
  const [code, setCode] = useState("");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [group, setGroup] = useState<HospitalGroup>("phyathai");
  const [namePatterns, setNamePatterns] = useState<string[]>([]);
  const [refNoPatterns, setRefNoPatterns] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [showTester, setShowTester] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setFormError("");
    setCode("");
    setNameTh("");
    setNameEn("");
    setGroup("phyathai");
    setNamePatterns([]);
    setRefNoPatterns([]);
    setIsActive(true);
    setShowTester(false);
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanNameTh = nameTh.trim();

    if (!cleanCode) {
      setFormError("กรุณาระบุรหัสโรงพยาบาล");
      return;
    }
    if (!cleanNameTh) {
      setFormError("กรุณาระบุชื่อโรงพยาบาล (ภาษาไทย)");
      return;
    }
    for (const pat of refNoPatterns) {
      const err = validateRefPattern(pat);
      if (err) {
        setFormError(err);
        return;
      }
    }

    setFormError("");
    try {
      await onSubmit({
        code: cleanCode,
        name_th: cleanNameTh,
        name_en: nameEn.trim() || null,
        hospital_group: group,
        name_patterns: namePatterns,
        ref_no_patterns: refNoPatterns,
        is_active: isActive,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถเพิ่มข้อมูลโรงพยาบาลได้",
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>เพิ่มไซต์โรงพยาบาล</DialogTitle>
          <DialogDescription>
            ตั้งค่าชื่อโรงพยาบาลและรูปแบบการจับคู่เอกสารสำหรับใช้อ่านไฟล์ PDF
            และซิงก์ข้อมูลจากพอร์ทัล
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hospital-create-code">รหัสไซต์ *</Label>
              <Input
                id="hospital-create-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="เช่น PT2, PLK"
                className="font-mono uppercase"
                maxLength={32}
                disabled={submitting}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hospital-create-group">กลุ่มโรงพยาบาล *</Label>
              <Select
                value={group}
                onValueChange={(val) => setGroup(val as HospitalGroup)}
                disabled={submitting}
              >
                <SelectTrigger id="hospital-create-group" className="w-full">
                  <SelectValue>{getGroupLabel(group)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {GROUP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-create-name-th">
              ชื่อโรงพยาบาล (ภาษาไทย) *
            </Label>
            <Input
              id="hospital-create-name-th"
              value={nameTh}
              onChange={(e) => setNameTh(e.target.value)}
              placeholder="เช่น รพ. พญาไท 2"
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-create-name-en">
              ชื่อโรงพยาบาล (ภาษาอังกฤษ)
            </Label>
            <Input
              id="hospital-create-name-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="เช่น Phyathai 2 Hospital"
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-create-name-patterns">
              ชื่อเรียกอื่นในเอกสาร
            </Label>
            <p className="text-[11px] text-muted-foreground">
              ชื่ออื่นที่อาจปรากฏในไฟล์ PDF หรือแบบฟอร์มพอร์ทัล (เช่น
              โรงพยาบาลพญาไท 2, Phyathai 2)
            </p>
            <PatternTagInput
              id="hospital-create-name-patterns"
              values={namePatterns}
              onChange={setNamePatterns}
              placeholder="เพิ่มชื่อเรียกอื่นแล้วกด Enter..."
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-create-ref-patterns">
              รูปแบบ / คำนำหน้า Ref No ในเอกสาร
            </Label>
            <p className="text-[11px] text-muted-foreground">
              คำนำหน้า (เช่น <span className="font-mono">ITUPTP-</span>) หรือ
              regex (เช่น <span className="font-mono">^ITUPT2-\d+</span>)
              สำหรับจับคู่กรณีไม่พบชื่อโรงพยาบาลที่ตรงกัน
            </p>
            <PatternTagInput
              id="hospital-create-ref-patterns"
              values={refNoPatterns}
              onChange={setRefNoPatterns}
              placeholder="เพิ่มคำนำหน้าหรือ regex แล้วกด Enter..."
              mono
              showRuleType
              disabled={submitting}
              validateItem={validateRefPattern}
            />
          </div>

          {/* Collapsible Pattern & Regex Tester */}
          <div className="rounded-md border bg-muted/20">
            <button
              type="button"
              onClick={() => setShowTester((prev) => !prev)}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/40"
            >
              <span className="inline-flex items-center gap-1.5">
                <FlaskConical className="size-3.5 text-muted-foreground" />
                <span>ทดสอบรูปแบบการจับคู่ก่อนบันทึก</span>
              </span>
              {showTester ? (
                <ChevronUp className="size-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="size-4 text-muted-foreground" />
              )}
            </button>
            {showTester && (
              <div className="border-t px-3 py-3">
                <HospitalPatternTester
                  idPrefix="create-dialog-tester"
                  nameTh={nameTh}
                  nameEn={nameEn}
                  namePatterns={namePatterns}
                  refNoPatterns={refNoPatterns}
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5">
            <div className="space-y-0.5">
              <Label
                htmlFor="hospital-create-active"
                className="text-sm font-medium"
              >
                เปิดใช้งานไซต์
              </Label>
              <p className="text-[11px] text-muted-foreground">
                ไซต์ที่ปิดใช้งานจะถูกข้ามระหว่างการจับคู่เอกสารอัตโนมัติ
              </p>
            </div>
            <Switch
              id="hospital-create-active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={submitting}
            />
          </div>

          {formError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "กำลังบันทึก..." : "เพิ่มโรงพยาบาล"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
