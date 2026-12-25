"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
} from "@/lib/api/hospitals";
import { getListReturnUrl } from "@/lib/list-return-url";
import { hospitalKeys, requestKeys } from "@/lib/query-keys";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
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
import { Plus, ShieldAlert } from "lucide-react";
import { GROUP_OPTIONS, getGroupLabel } from "../_lib/hospital-meta";
import { validateRefPattern } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";
import { PatternTagInput } from "./pattern-tag-input";

export default function CreateHospital() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [backHref, setBackHref] = useState("/hospitals");

  const [code, setCode] = useState("");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [group, setGroup] = useState<HospitalGroup>("phyathai");
  const [namePatterns, setNamePatterns] = useState<string[]>([]);
  const [refNoPatterns, setRefNoPatterns] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    setBackHref(getListReturnUrl("/hospitals"));
  }, []);

  const createMutation = useMutation({
    mutationFn: (payload: HospitalPayload) =>
      hospitalService.createHospital(payload),
    onSuccess: (created) => {
      toast.success(`เพิ่มไซต์โรงพยาบาล ${created.code} เรียบร้อยแล้ว`);
      queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
      queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
      router.push(backHref);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : "ไม่สามารถเพิ่มข้อมูลโรงพยาบาลได้";
      setFormError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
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
    createMutation.mutate({
      code: cleanCode,
      name_th: cleanNameTh,
      name_en: nameEn.trim() || null,
      hospital_group: group,
      name_patterns: namePatterns,
      ref_no_patterns: refNoPatterns,
      is_active: isActive,
    });
  };

  if (!isAdmin) {
    return (
      <div className="w-full py-12">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ShieldAlert />
            </EmptyMedia>
            <EmptyTitle>ต้องใช้สิทธิ์ผู้ดูแลระบบ</EmptyTitle>
            <EmptyDescription>
              เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถเพิ่มข้อมูลโรงพยาบาลและตั้งค่ารูปแบบการจับคู่เอกสารได้
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  const submitting = createMutation.isPending;

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-base font-semibold tracking-tight sm:text-lg">
              เพิ่มไซต์โรงพยาบาล
            </h1>
            <HospitalGroupBadge group={group} />
            <HospitalStatusIndicator isActive={isActive} />
          </div>
          <p className="text-xs text-muted-foreground">
            ตั้งค่าชื่อโรงพยาบาลและรูปแบบการจับคู่เอกสารสำหรับใช้อ่านไฟล์ PDF
            และซิงก์ข้อมูลจากพอร์ทัล
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting}
            nativeButton={false}
            render={<Link href={backHref} />}
          >
            ยกเลิก
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            <Plus data-icon="inline-start" />
            <span>{submitting ? "กำลังบันทึก..." : "เพิ่มโรงพยาบาล"}</span>
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card size="sm">
            <CardHeader>
              <CardTitle>ข้อมูลพื้นฐาน</CardTitle>
              <CardDescription>
                ข้อมูลหลักของไซต์โรงพยาบาลที่ใช้แสดงผลทั่วทั้งระบบ
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-code">รหัสไซต์ *</Label>
                  <Input
                    id="new-hospital-code"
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
                  <Label htmlFor="new-hospital-group">กลุ่มโรงพยาบาล *</Label>
                  <Select
                    value={group}
                    onValueChange={(val) => setGroup(val as HospitalGroup)}
                    disabled={submitting}
                  >
                    <SelectTrigger id="new-hospital-group" className="w-full">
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
                <Label htmlFor="new-hospital-name-th">
                  ชื่อโรงพยาบาล (ภาษาไทย) *
                </Label>
                <Input
                  id="new-hospital-name-th"
                  value={nameTh}
                  onChange={(e) => setNameTh(e.target.value)}
                  placeholder="เช่น รพ. พญาไท 2"
                  disabled={submitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-hospital-name-en">
                  ชื่อโรงพยาบาล (ภาษาอังกฤษ)
                </Label>
                <Input
                  id="new-hospital-name-en"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="เช่น Phyathai 2 Hospital"
                  disabled={submitting}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="new-hospital-active"
                    className="text-sm font-medium"
                  >
                    เปิดใช้งานไซต์
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    ไซต์ที่ปิดใช้งานจะถูกข้ามระหว่างการจับคู่เอกสารอัตโนมัติ
                  </p>
                </div>
                <Switch
                  id="new-hospital-active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={submitting}
                />
              </div>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>รูปแบบการจับคู่เอกสาร</CardTitle>
              <CardDescription>
                กำหนดชื่อเรียกอื่นและคำนำหน้าหรือ Regex ของ Ref No
                สำหรับใช้อ่านไฟล์ PDF และซิงก์ข้อมูลจากพอร์ทัล
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="new-hospital-name-patterns">
                  ชื่อเรียกอื่นในเอกสาร
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  ชื่ออื่นที่อาจปรากฏในไฟล์ PDF หรือแบบฟอร์มพอร์ทัล (เช่น
                  โรงพยาบาลพญาไท 2, Phyathai 2)
                </p>
                <PatternTagInput
                  id="new-hospital-name-patterns"
                  values={namePatterns}
                  onChange={setNamePatterns}
                  placeholder="เพิ่มชื่อเรียกอื่นแล้วกด Enter..."
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-hospital-ref-patterns">
                  รูปแบบ / คำนำหน้า Ref No ในเอกสาร
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  คำนำหน้า (เช่น <span className="font-mono">ITUPTP-</span>)
                  หรือ regex (เช่น{" "}
                  <span className="font-mono">^ITUPT2-\d+</span>)
                  สำหรับจับคู่กรณีไม่พบชื่อโรงพยาบาลที่ตรงกัน
                </p>
                <PatternTagInput
                  id="new-hospital-ref-patterns"
                  values={refNoPatterns}
                  onChange={setRefNoPatterns}
                  placeholder="เพิ่มคำนำหน้าหรือ regex แล้วกด Enter..."
                  mono
                  showRuleType
                  disabled={submitting}
                  validateItem={validateRefPattern}
                />
              </div>
            </CardContent>
          </Card>

          {formError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              nativeButton={false}
              render={<Link href={backHref} />}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              <Plus data-icon="inline-start" />
              <span>{submitting ? "กำลังบันทึก..." : "เพิ่มโรงพยาบาล"}</span>
            </Button>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <Card size="sm">
            <CardHeader>
              <CardTitle>ทดสอบรูปแบบการจับคู่</CardTitle>
              <CardDescription>
                ทดสอบกับค่าที่กำลังกรอกอยู่แบบเรียลไทม์ก่อนบันทึก
              </CardDescription>
            </CardHeader>
            <CardContent>
              <HospitalPatternTester
                idPrefix="new-page-tester"
                nameTh={nameTh}
                nameEn={nameEn}
                namePatterns={namePatterns}
                refNoPatterns={refNoPatterns}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </form>
  );
}
