"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { hospitalService } from "@/lib/api/hospitals";
import { urgentService } from "@/lib/api/urgent";
import { hospitalKeys, urgentKeys } from "@/lib/query-keys";
import { LoadingButton } from "@/components/loading-button";
import { StatusToast } from "@/components/status-toast";
import { RefCheckAlert } from "./ref-check-alert";
import { UrgentAdScriptPanel } from "./urgent-ad-script-panel";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "./urgent-account-helpers";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Textarea } from "@repo/ui/components/textarea";
import { ArrowLeft, Eye, EyeOff, KeyRound } from "lucide-react";

const REQ_TYPES = [
  "ขอ Username",
  "ขอ Reset Password",
  "ขอเพิ่ม/เปลี่ยนสิทธิ์",
  "ขอยกเลิกผู้ใช้",
  "ไม่ระบุ",
] as const;

const ACCOUNT_OPTIONS = [
  { code: "AD", label: "AD (Domain)" },
  { code: "EMAIL", label: "Email" },
  { code: "INTERNET", label: "Internet" },
  { code: "EXT_WEB_APP", label: "External Web App" },
  { code: "VPN", label: "VPN" },
] as const;

export default function UrgentNewForm() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const canEdit = user?.role === "admin" || user?.role === "operator";

  const [errorMsg, setErrorMsg] = useState("");
  const [requestId, setRequestId] = useState("");
  const [reqType, setReqType] = useState<string>("ไม่ระบุ");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [position, setPosition] = useState("");
  const [departmentAffil, setDepartmentAffil] = useState("");
  const [division, setDivision] = useState("");
  const [department, setDepartment] = useState("");
  const [provisionedUsername, setProvisionedUsername] = useState("");
  const [provisionedEmail, setProvisionedEmail] = useState("");
  const [isUsernameCustomized, setIsUsernameCustomized] = useState(false);
  const [isEmailCustomized, setIsEmailCustomized] = useState(false);
  const [initialPassword, setInitialPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [additionalInfo, setAdditionalInfo] = useState("");
  const [hospitalIds, setHospitalIds] = useState<number[]>([]);
  const [accountCodes, setAccountCodes] = useState<string[]>([]);

  const { data: hospitalsData } = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    staleTime: 5 * 60_000,
    enabled: canEdit,
  });
  const hospitals = useMemo(
    () => hospitalsData?.hospitals ?? [],
    [hospitalsData?.hospitals],
  );
  const selectedHospitals = useMemo(
    () => hospitals.filter((h) => hospitalIds.includes(h.id)),
    [hospitals, hospitalIds],
  );

  useEffect(() => {
    if (isUsernameCustomized) return;
    setProvisionedUsername(deriveUrgentUsername(nameEn, employeeId));
  }, [nameEn, employeeId, isUsernameCustomized]);

  useEffect(() => {
    if (isEmailCustomized) return;
    setProvisionedEmail(
      deriveUrgentEmail({
        username: provisionedUsername,
        requestId,
        hospitals: selectedHospitals,
      }),
    );
  }, [provisionedUsername, requestId, selectedHospitals, isEmailCustomized]);

  const createMutation = useMutation({
    mutationFn: () =>
      urgentService.create({
        request_id: requestId.trim() || null,
        req_type: reqType,
        name_th: nameTh.trim() || null,
        name_en: nameEn.trim() || null,
        employee_id: employeeId.trim() || null,
        position: position.trim() || null,
        department_affil: departmentAffil.trim() || null,
        division: division.trim() || null,
        department: department.trim() || null,
        provisioned_username: provisionedUsername.trim() || null,
        provisioned_email: provisionedEmail.trim() || null,
        password: initialPassword.trim() ? initialPassword : null,
        additional_info: additionalInfo.trim() || null,
        hospital_ids: hospitalIds,
        account_codes: accountCodes,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      router.push(`/urgent/${created.id}`);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "ไม่สามารถบันทึกงานเร่งด่วนได้");
    },
  });

  const toggleHospital = (id: number) => {
    setHospitalIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAccount = (code: string) => {
    setAccountCodes((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (!nameTh.trim() && !nameEn.trim() && !employeeId.trim()) {
      setErrorMsg("กรุณากรอกอย่างน้อยชื่อผู้ขอ หรือรหัสพนักงาน");
      return;
    }
    createMutation.mutate();
  };

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <Link
          href="/urgent"
          className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
        >
          <ArrowLeft className="size-3.5" />
          กลับไปหน้างานเร่งด่วน
        </Link>
        <StatusToast
          tone="error"
          message="คุณไม่มีสิทธิ์สร้างรายการงานเร่งด่วน"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Link
          href="/urgent"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          งานเร่งด่วน
        </Link>
        <h1 className="text-lg font-semibold text-foreground">
          สร้างงานเร่งด่วน (กรอกข้อมูลเอง)
        </h1>
        <p className="text-xs text-muted-foreground">
          กรอกข้อมูลผู้ขอสิทธิ์สำหรับงานเร่งด่วนที่ยังไม่มีในระบบ Portal
          สามารถแนบไฟล์ PDF
          และตั้งรหัสผ่านเพิ่มเติมได้ในหน้ารายละเอียดหลังบันทึก
        </p>
      </div>

      {errorMsg && (
        <StatusToast
          tone="error"
          message={errorMsg}
          onClose={() => setErrorMsg("")}
        />
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-border bg-card p-6"
      >
        <p className="text-[11px] text-muted-foreground">
          <span className="font-semibold text-destructive">*</span>{" "}
          จำเป็นต้องกรอกอย่างน้อย 1 ช่อง (ชื่อภาษาไทย, ชื่อภาษาอังกฤษ หรือรหัสพนักงาน) ส่วนฟิลด์อื่นเว้นว่างและแก้ไขย้อนหลังได้
        </p>

        <div className="space-y-2">
          <div className="space-y-1.5 sm:max-w-sm">
            <Label htmlFor="urgent-new-request-id" className="text-xs">
              Request ID / เลขที่คำขอ (Ref No)
            </Label>
            <Input
              id="urgent-new-request-id"
              value={requestId}
              onChange={(e) => setRequestId(e.target.value)}
              placeholder="เช่น ITUPTP-26-00499 (เว้นว่างได้)"
              className="h-9 font-mono text-xs"
            />
          </div>
          <RefCheckAlert refNo={requestId} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-name-th" className="text-xs">
              ชื่อ-นามสกุล (ภาษาไทย){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="urgent-new-name-th"
              value={nameTh}
              onChange={(e) => setNameTh(e.target.value)}
              placeholder="เช่น นายสมชาย ใจดี"
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-name-en" className="text-xs">
              ชื่อ-นามสกุล (ภาษาอังกฤษ){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="urgent-new-name-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Somchai Jaidee"
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-emp-id" className="text-xs">
              รหัสพนักงาน <span className="text-destructive">*</span>
            </Label>
            <Input
              id="urgent-new-emp-id"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder="เช่น 123456"
              className="h-9 font-mono text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">ประเภทคำขอ</Label>
            <Select value={reqType} onValueChange={(v) => v && setReqType(v)}>
              <SelectTrigger className="h-9 text-xs">
                <SelectValue>{reqType}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {REQ_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-position" className="text-xs">
              ตำแหน่ง
            </Label>
            <Input
              id="urgent-new-position"
              value={position}
              onChange={(e) => setPosition(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-affil" className="text-xs">
              สังกัด
            </Label>
            <Input
              id="urgent-new-affil"
              value={departmentAffil}
              onChange={(e) => setDepartmentAffil(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-division" className="text-xs">
              ฝ่าย
            </Label>
            <Input
              id="urgent-new-division"
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="urgent-new-department" className="text-xs">
              แผนก
            </Label>
            <Input
              id="urgent-new-department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">โรงพยาบาล</Label>
          <div className="flex flex-wrap gap-1.5">
            {hospitals.map((h) => {
              const active = hospitalIds.includes(h.id);
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => toggleHospital(h.id)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-muted"
                  }`}
                >
                  {h.code}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">สิทธิ์ที่ขอ</Label>
          <div className="flex flex-wrap gap-1.5">
            {ACCOUNT_OPTIONS.map((opt) => {
              const active = accountCodes.includes(opt.code);
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => toggleAccount(opt.code)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                    active
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border bg-background text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="urgent-new-info" className="text-xs">
            รายละเอียดเพิ่มเติม / หมายเหตุ
          </Label>
          <Textarea
            id="urgent-new-info"
            value={additionalInfo}
            onChange={(e) => setAdditionalInfo(e.target.value)}
            rows={3}
            className="text-xs"
          />
        </div>

        <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
          <div className="space-y-0.5">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <KeyRound className="size-3.5 text-primary" />
              ข้อมูลบัญชีที่สร้าง (ถ้ามี)
            </h2>
            <p className="text-[11px] text-muted-foreground">
              รหัสผ่านจะถูกเข้ารหัสด้วย AES-256-GCM และลบอัตโนมัติตามกำหนดเวลา
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="urgent-new-username" className="text-xs">
                  Username ที่สร้าง
                </Label>
                {isUsernameCustomized && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsUsernameCustomized(false);
                      setProvisionedUsername(
                        deriveUrgentUsername(nameEn, employeeId),
                      );
                    }}
                    className="text-[11px] text-primary hover:underline"
                  >
                    สร้างอัตโนมัติ
                  </button>
                )}
              </div>
              <Input
                id="urgent-new-username"
                value={provisionedUsername}
                onChange={(e) => {
                  setIsUsernameCustomized(true);
                  setProvisionedUsername(e.target.value);
                }}
                placeholder="เช่น somchai_j"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="urgent-new-email" className="text-xs">
                  Email ที่สร้าง
                </Label>
                {isEmailCustomized && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsEmailCustomized(false);
                      setProvisionedEmail(
                        deriveUrgentEmail({
                          username: provisionedUsername,
                          requestId,
                          hospitals: selectedHospitals,
                        }),
                      );
                    }}
                    className="text-[11px] text-primary hover:underline"
                  >
                    สร้างอัตโนมัติ
                  </button>
                )}
              </div>
              <Input
                id="urgent-new-email"
                type="email"
                value={provisionedEmail}
                onChange={(e) => {
                  setIsEmailCustomized(true);
                  setProvisionedEmail(e.target.value);
                }}
                placeholder="e.g. somchai.j@phyathai.com"
                className="h-9 font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="urgent-new-password" className="text-xs">
                Password (รหัสผ่านชั่วคราว)
              </Label>
              <div className="relative">
                <Input
                  id="urgent-new-password"
                  type={showPassword ? "text" : "password"}
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  placeholder="ระบุรหัสผ่านชั่วคราว (เว้นว่างได้)"
                  autoComplete="new-password"
                  className="h-9 pr-10 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                  className="absolute top-1/2 right-1.5 -translate-y-1/2"
                >
                  {showPassword ? (
                    <EyeOff className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          <UrgentAdScriptPanel
            requestId={requestId}
            nameTh={nameTh}
            nameEn={nameEn}
            employeeId={employeeId}
            position={position}
            department={department}
            division={division}
            hospitals={hospitals.filter((h) => hospitalIds.includes(h.id))}
            accountCodes={accountCodes}
            username={provisionedUsername}
            password={initialPassword}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={createMutation.isPending}
            onClick={() => router.push("/urgent")}
          >
            ยกเลิก
          </Button>
          <LoadingButton
            type="submit"
            size="sm"
            isLoading={createMutation.isPending}
          >
            <span>บันทึกงานเร่งด่วน</span>
          </LoadingButton>
        </div>
      </form>
    </div>
  );
}
