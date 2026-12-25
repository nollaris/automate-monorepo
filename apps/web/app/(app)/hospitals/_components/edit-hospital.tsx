"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/providers/auth-provider";
import { useBreadcrumbLabel } from "@/providers/breadcrumb-provider";
import {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
} from "@/lib/api/hospitals";
import { getListReturnUrl } from "@/lib/list-return-url";
import { hospitalKeys, requestKeys } from "@/lib/query-keys";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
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
import {
  ArrowLeft,
  Building2,
  Clock,
  Link2,
  Save,
  ShieldAlert,
  Trash2,
  Users,
} from "lucide-react";
import {
  formatThaiDateTime,
  GROUP_OPTIONS,
  getGroupLabel,
} from "../_lib/hospital-meta";
import { validateRefPattern } from "../_lib/hospital-patterns";
import { HospitalGroupBadge } from "./hospital-group-badge";
import { HospitalPatternTester } from "./hospital-pattern-tester";
import { HospitalStatusIndicator } from "./hospital-status-indicator";
import { EditHospitalSkeleton } from "./hospitals-skeleton";
import { PatternTagInput } from "./pattern-tag-input";

export default function EditHospital() {
  const params = useParams();
  const rawId = (params?.id as string | undefined) ?? "";
  const hospitalId = Number(rawId);
  const validId = Number.isInteger(hospitalId) && hospitalId > 0;

  const router = useRouter();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isAdmin = currentUser?.role === "admin";

  const [backHref, setBackHref] = useState("/hospitals");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [code, setCode] = useState("");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [group, setGroup] = useState<HospitalGroup>("phyathai");
  const [namePatterns, setNamePatterns] = useState<string[]>([]);
  const [refNoPatterns, setRefNoPatterns] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [hydratedId, setHydratedId] = useState<number | null>(null);

  useEffect(() => {
    setBackHref(getListReturnUrl("/hospitals"));
  }, []);

  const hospitalQuery = useQuery({
    queryKey: hospitalKeys.detail(rawId),
    queryFn: () => hospitalService.getHospital(hospitalId),
    enabled: isAdmin && validId,
  });

  const hospital = hospitalQuery.data;

  useBreadcrumbLabel(hospital?.code, {
    isError:
      !validId ||
      hospitalQuery.isError ||
      (!hospitalQuery.isLoading && !hospital),
  });

  useEffect(() => {
    if (!hospital || hydratedId === hospital.id) return;
    setCode(hospital.code);
    setNameTh(hospital.name_th);
    setNameEn(hospital.name_en ?? "");
    setGroup(hospital.hospital_group);
    setNamePatterns(hospital.name_patterns ?? []);
    setRefNoPatterns(hospital.ref_no_patterns ?? []);
    setIsActive(hospital.is_active);
    setFormError("");
    setHydratedId(hospital.id);
  }, [hospital, hydratedId]);

  const invalidateHospitalCaches = () => {
    queryClient.invalidateQueries({ queryKey: hospitalKeys.all });
    queryClient.invalidateQueries({ queryKey: requestKeys.filters() });
  };

  const updateMutation = useMutation({
    mutationFn: (payload: HospitalPayload) =>
      hospitalService.updateHospital(hospitalId, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(hospitalKeys.detail(rawId), updated);
      toast.success(`บันทึกข้อมูลไซต์ ${updated.code} เรียบร้อยแล้ว`);
      invalidateHospitalCaches();
      router.push(backHref);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกข้อมูลโรงพยาบาลได้";
      setFormError(msg);
      toast.error(msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => hospitalService.deleteHospital(hospitalId),
    onSuccess: () => {
      setDeleteOpen(false);
      toast.success(
        hospital
          ? `ลบไซต์โรงพยาบาล ${hospital.code} แล้ว`
          : "ลบไซต์โรงพยาบาลเรียบร้อยแล้ว",
      );
      invalidateHospitalCaches();
      router.push("/hospitals");
    },
    onError: (err: unknown) => {
      setDeleteOpen(false);
      toast.error(
        err instanceof Error ? err.message : "ไม่สามารถลบข้อมูลโรงพยาบาลได้",
      );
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
    updateMutation.mutate({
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
              เฉพาะผู้ดูแลระบบเท่านั้นที่สามารถแก้ไขข้อมูลโรงพยาบาลและรูปแบบการจับคู่เอกสารได้
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  if (hospitalQuery.isLoading) {
    return <EditHospitalSkeleton />;
  }

  if (!validId || hospitalQuery.isError || !hospital) {
    return (
      <div className="w-full py-12">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2 />
            </EmptyMedia>
            <EmptyTitle>ไม่พบข้อมูลไซต์โรงพยาบาล</EmptyTitle>
            <EmptyDescription>
              {hospitalQuery.error instanceof Error
                ? hospitalQuery.error.message
                : "ไม่พบไซต์โรงพยาบาลที่ต้องการแก้ไข หรือรายการนี้อาจถูกลบไปแล้ว"}
            </EmptyDescription>
          </EmptyHeader>
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/hospitals" />}
          >
            <ArrowLeft data-icon="inline-start" />
            กลับไปหน้ารายการโรงพยาบาล
          </Button>
        </Empty>
      </div>
    );
  }

  const submitting = updateMutation.isPending;

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="-ml-2 text-muted-foreground"
            render={<Link href={backHref} />}
          >
            <ArrowLeft data-icon="inline-start" />
            <span>กลับไปหน้ารายการ</span>
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono font-semibold">
              {code || hospital.code}
            </Badge>
            <h1 className="text-base font-semibold tracking-tight sm:text-lg">
              {nameTh || hospital.name_th}
            </h1>
            <HospitalGroupBadge group={group} />
            <HospitalStatusIndicator isActive={isActive} />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={submitting || deleteMutation.isPending}
            onClick={() => setDeleteOpen(true)}
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 data-icon="inline-start" />
            <span>ลบโรงพยาบาล</span>
          </Button>
          <Button type="submit" size="sm" disabled={submitting}>
            <Save data-icon="inline-start" />
            <span>
              {submitting ? "กำลังบันทึก..." : "บันทึกการเปลี่ยนแปลง"}
            </span>
          </Button>
        </div>
      </div>

      {/* Main 2-column layout */}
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
                  <Label htmlFor="edit-hospital-code">รหัสไซต์ *</Label>
                  <Input
                    id="edit-hospital-code"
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
                  <Label htmlFor="edit-hospital-group">กลุ่มโรงพยาบาล *</Label>
                  <Select
                    value={group}
                    onValueChange={(val) => setGroup(val as HospitalGroup)}
                    disabled={submitting}
                  >
                    <SelectTrigger id="edit-hospital-group" className="w-full">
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
                <Label htmlFor="edit-hospital-name-th">
                  ชื่อโรงพยาบาล (ภาษาไทย) *
                </Label>
                <Input
                  id="edit-hospital-name-th"
                  value={nameTh}
                  onChange={(e) => setNameTh(e.target.value)}
                  placeholder="เช่น รพ. พญาไท 2"
                  disabled={submitting}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-hospital-name-en">
                  ชื่อโรงพยาบาล (ภาษาอังกฤษ)
                </Label>
                <Input
                  id="edit-hospital-name-en"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="เช่น Phyathai 2 Hospital"
                  disabled={submitting}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2.5">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="edit-hospital-active"
                    className="text-sm font-medium"
                  >
                    เปิดใช้งานไซต์
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    ไซต์ที่ปิดใช้งานจะถูกข้ามระหว่างการจับคู่เอกสารอัตโนมัติ
                  </p>
                </div>
                <Switch
                  id="edit-hospital-active"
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
                <Label htmlFor="edit-hospital-name-patterns">
                  ชื่อเรียกอื่นในเอกสาร
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  ชื่ออื่นที่อาจปรากฏในไฟล์ PDF หรือแบบฟอร์มพอร์ทัล (เช่น
                  โรงพยาบาลพญาไท 2, Phyathai 2)
                </p>
                <PatternTagInput
                  id="edit-hospital-name-patterns"
                  values={namePatterns}
                  onChange={setNamePatterns}
                  placeholder="เพิ่มชื่อเรียกอื่นแล้วกด Enter..."
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-hospital-ref-patterns">
                  รูปแบบ / คำนำหน้า Ref No ในเอกสาร
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  คำนำหน้า (เช่น <span className="font-mono">ITUPTP-</span>)
                  หรือ regex (เช่น{" "}
                  <span className="font-mono">^ITUPT2-\d+</span>)
                  สำหรับจับคู่กรณีไม่พบชื่อโรงพยาบาลที่ตรงกัน
                </p>
                <PatternTagInput
                  id="edit-hospital-ref-patterns"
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
              render={<Link href={backHref} />}
            >
              ยกเลิก
            </Button>
            <Button type="submit" disabled={submitting}>
              <Save data-icon="inline-start" />
              <span>
                {submitting ? "กำลังบันทึก..." : "บันทึกการเปลี่ยนแปลง"}
              </span>
            </Button>
          </div>
        </div>

        {/* Sticky side panel */}
        <div className="space-y-4 lg:sticky lg:top-20">
          <Card size="sm">
            <CardHeader>
              <CardTitle>ทดสอบรูปแบบการจับคู่</CardTitle>
              <CardDescription>
                ทดสอบกับค่าที่กำลังแก้ไขอยู่แบบเรียลไทม์ก่อนบันทึก
              </CardDescription>
            </CardHeader>
            <CardContent>
              <HospitalPatternTester
                idPrefix="edit-page-tester"
                nameTh={nameTh}
                nameEn={nameEn}
                namePatterns={namePatterns}
                refNoPatterns={refNoPatterns}
              />
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>ข้อมูลสรุปไซต์</CardTitle>
              <CardDescription>สถิติการเชื่อมโยงข้อมูลปัจจุบัน</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Link2 className="size-3.5" />
                  คำขอที่เชื่อมโยง
                </span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {hospital.request_count.toLocaleString("th-TH")} รายการ
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Users className="size-3.5" />
                  ผู้ใช้งานในขอบเขต
                </span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {(hospital.user_count ?? 0).toLocaleString("th-TH")} คน
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t pt-3">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3.5" />
                  สร้างเมื่อ
                </span>
                <span className="text-foreground">
                  {formatThaiDateTime(hospital.created_at)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="size-3.5" />
                  อัปเดตล่าสุด
                </span>
                <span className="text-foreground">
                  {formatThaiDateTime(hospital.updated_at)}
                </span>
              </div>
              {hospital.request_count > 0 && (
                <p className="rounded-md border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
                  ไซต์นี้มีคำขอที่เชื่อมโยงอยู่ จึงไม่สามารถลบถาวรได้
                  หากต้องการหยุดใช้งานให้ปิดสวิตช์{" "}
                  <span className="font-medium text-foreground">
                    เปิดใช้งานไซต์
                  </span>{" "}
                  แทน
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <AlertDialog
        open={deleteOpen}
        onOpenChange={(open) =>
          !deleteMutation.isPending && setDeleteOpen(open)
        }
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>ลบไซต์โรงพยาบาล</AlertDialogTitle>
            {hospital.request_count > 0 ? (
              <AlertDialogDescription>
                <span className="font-mono font-semibold text-foreground">
                  {hospital.code}
                </span>{" "}
                ({hospital.name_th}) ไม่สามารถลบได้ เนื่องจากเชื่อมโยงกับคำขอ{" "}
                <span className="font-semibold text-foreground">
                  {hospital.request_count}
                </span>{" "}
                รายการ กรุณาเปลี่ยนสถานะเป็น{" "}
                <span className="font-semibold text-foreground">ปิดใช้งาน</span>{" "}
                แทน
              </AlertDialogDescription>
            ) : (
              <AlertDialogDescription>
                การดำเนินการนี้จะลบ{" "}
                <span className="font-mono font-semibold text-foreground">
                  {hospital.code}
                </span>{" "}
                ({hospital.name_th}) ถาวร
                และนำออกจากขอบเขตสิทธิ์ของผู้ใช้งานทั้งหมดที่อ้างอิงไซต์นี้
              </AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>
              {hospital.request_count > 0 ? "ปิด" : "ยกเลิก"}
            </AlertDialogCancel>
            {hospital.request_count === 0 && (
              <AlertDialogAction
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
              >
                {deleteMutation.isPending ? "กำลังลบ..." : "ลบโรงพยาบาล"}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
