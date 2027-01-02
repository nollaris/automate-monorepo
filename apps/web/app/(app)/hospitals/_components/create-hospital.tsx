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
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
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
import { Separator } from "@repo/ui/components/separator";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { StatusToast } from "@/components/status-toast";
import { Building2, Check, Circle, ShieldAlert } from "lucide-react";
import { GROUP_OPTIONS, getGroupLabel } from "../_lib/hospital-meta";
import { validateRefPattern } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";
import { PatternTagInput } from "./pattern-tag-input";

interface CreateHospitalProps {
  showHeader?: boolean;
}

export default function CreateHospital({
  showHeader = true,
}: CreateHospitalProps = {}) {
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
      toast.success(`เพิ่มไซต์ ${created.code} เรียบร้อยแล้ว`);
      queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
      queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
      router.push(backHref);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : "ไม่สามารถเพิ่มโรงพยาบาลได้";
      setFormError(msg);
      toast.error(msg);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanNameTh = nameTh.trim();

    if (!cleanCode) {
      setFormError("กรุณาระบุรหัสไซต์");
      return;
    }
    if (!cleanNameTh) {
      setFormError("กรุณาระบุชื่อภาษาไทย");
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

  if (currentUser && !isAdmin) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>ไม่มีสิทธิ์เข้าถึง</EmptyTitle>
              <EmptyDescription>
                หน้านี้เปิดให้ใช้งานได้เฉพาะผู้ดูแลระบบเท่านั้น
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const submitting = createMutation.isPending;

  const checklist = [
    { label: "รหัสไซต์", done: code.trim().length > 0 },
    { label: "ชื่อไทย", done: nameTh.trim().length > 0 },
    { label: "ชื่ออังกฤษ", done: nameEn.trim().length > 0 },
    { label: "ชื่อเรียกอื่น", done: namePatterns.length > 0 },
    { label: "รูปแบบ Ref No", done: refNoPatterns.length > 0 },
  ];
  const completedCount = checklist.filter((item) => item.done).length;

  return (
    <div className="w-full space-y-4">
      {showHeader && (
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-foreground">
            เพิ่มไซต์โรงพยาบาล
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            กำหนดข้อมูลไซต์และรูปแบบจับคู่เอกสาร
          </p>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid items-start gap-4 lg:grid-cols-3"
        noValidate
      >
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="border-b">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Building2 className="size-4 text-muted-foreground" />
                <span>ข้อมูลพื้นฐาน</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-5 pt-5">
              {formError && (
                <StatusToast
                  tone="error"
                  message={formError}
                  onClose={() => setFormError("")}
                />
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-code">รหัสไซต์ *</Label>
                  <Input
                    id="new-hospital-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="PT2"
                    className="font-mono uppercase"
                    maxLength={32}
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-group">กลุ่ม *</Label>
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-name-th">ชื่อภาษาไทย *</Label>
                  <Input
                    id="new-hospital-name-th"
                    value={nameTh}
                    onChange={(e) => setNameTh(e.target.value)}
                    placeholder="รพ. พญาไท 2"
                    disabled={submitting}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-name-en">ชื่อภาษาอังกฤษ</Label>
                  <Input
                    id="new-hospital-name-en"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="Phyathai 2 Hospital"
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
                <Label
                  htmlFor="new-hospital-active"
                  className="cursor-pointer text-sm font-medium"
                >
                  เปิดใช้งานไซต์
                </Label>
                <Switch
                  id="new-hospital-active"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                  disabled={submitting}
                />
              </div>

              <Separator />

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-name-patterns">
                    ชื่อเรียกอื่น
                  </Label>
                  <PatternTagInput
                    id="new-hospital-name-patterns"
                    values={namePatterns}
                    onChange={setNamePatterns}
                    placeholder="เช่น โรงพยาบาลพญาไท 2, Phyathai 2"
                    disabled={submitting}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-hospital-ref-patterns">
                    รูปแบบ Ref No
                  </Label>
                  <PatternTagInput
                    id="new-hospital-ref-patterns"
                    values={refNoPatterns}
                    onChange={setRefNoPatterns}
                    placeholder="เช่น ITUPT2- หรือ ^ITUPT2-\d+"
                    mono
                    showRuleType
                    disabled={submitting}
                    validateItem={validateRefPattern}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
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
                  {submitting && <Spinner data-icon="inline-start" />}
                  <span>เพิ่มโรงพยาบาล</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <Card size="sm">
            <CardHeader className="border-b">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">
                  ตัวอย่าง
                </CardTitle>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {completedCount}/{checklist.length}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-4">
              <div className="space-y-1.5 rounded-lg border bg-muted/30 p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="font-mono font-semibold">
                    {code.trim().toUpperCase() || "CODE"}
                  </Badge>
                  <HospitalGroupBadge group={group} />
                  <HospitalStatusIndicator isActive={isActive} />
                </div>
                <div className="text-sm font-medium text-foreground">
                  {nameTh.trim() || "ชื่อโรงพยาบาล"}
                </div>
                {nameEn.trim() && (
                  <div className="text-xs text-muted-foreground">
                    {nameEn.trim()}
                  </div>
                )}
              </div>

              <ul className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                {checklist.map((item) => (
                  <li
                    key={item.label}
                    className={
                      item.done
                        ? "flex items-center gap-1.5 text-foreground"
                        : "flex items-center gap-1.5 text-muted-foreground"
                    }
                  >
                    {item.done ? (
                      <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="size-3 shrink-0 opacity-40" />
                    )}
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader className="border-b">
              <CardTitle className="text-sm font-semibold">
                ทดสอบการจับคู่
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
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
      </form>
    </div>
  );
}
