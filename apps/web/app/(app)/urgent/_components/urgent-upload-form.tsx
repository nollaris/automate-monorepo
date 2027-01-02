"use client";

import React, { useMemo, useRef, useState } from "react";
import { useUrgentAccountDerivation } from "@/hooks/use-urgent-account-derivation";
import { useAdScriptCatalog } from "@/hooks/use-ad-script-catalog";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { LoadingButton } from "@/components/loading-button";
import { StatusToast } from "@/components/status-toast";
import { RefCheckAlert } from "./ref-check-alert";
import { UrgentAdScriptPanel } from "./urgent-ad-script-panel";
import {
  URGENT_ACCOUNT_OPTIONS,
  URGENT_REQ_TYPES,
} from "./urgent-detail-helpers";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "./urgent-account-helpers";
import { hospitalService, type HospitalSite } from "@/lib/api/hospitals";
import { urgentService, type UrgentPdfParseResult } from "@/lib/api/urgent";
import { hospitalKeys, urgentKeys } from "@/lib/query-keys";
import { getListReturnUrl } from "@/lib/list-return-url";
import { Badge } from "@repo/ui/components/badge";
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
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  UploadCloud,
  X,
} from "lucide-react";

const REQ_TYPES = URGENT_REQ_TYPES;
const ACCOUNT_OPTIONS = URGENT_ACCOUNT_OPTIONS;

export default function UrgentUploadForm({
  showHeader = true,
  initialHospitals,
}: {
  showHeader?: boolean;
  initialHospitals?: HospitalSite[];
} = {}) {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canEdit = user?.role === "admin" || user?.role === "operator";

  const [step, setStep] = useState<"upload" | "result">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [parsedMeta, setParsedMeta] = useState<{
    originalName: string;
    sizeBytes: number;
    parsedOk: boolean;
    hospitalLabels: string[];
  } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Form fields populated after parsing
  const [pdfTempToken, setPdfTempToken] = useState<string | null>(null);
  const [pdfOriginalName, setPdfOriginalName] = useState<string | null>(null);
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

  const { data: adScriptCatalog } = useAdScriptCatalog();
  const { data: hospitalsData } = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    initialData: initialHospitals ? { hospitals: initialHospitals } : undefined,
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

  useUrgentAccountDerivation({
    nameEn,
    employeeId,
    requestId,
    hospitals: selectedHospitals,
    provisionedUsername,
    isUsernameCustomized,
    isEmailCustomized,
    onUsernameChange: setProvisionedUsername,
    onEmailChange: setProvisionedEmail,
  });

  const resetUpload = () => {
    setStep("upload");
    setSelectedFile(null);
    setErrorMsg("");
    setParsedMeta(null);
    setWarnings([]);
    setPdfTempToken(null);
    setPdfOriginalName(null);
    setRequestId("");
    setReqType("ไม่ระบุ");
    setNameTh("");
    setNameEn("");
    setEmployeeId("");
    setPosition("");
    setDepartmentAffil("");
    setDivision("");
    setDepartment("");
    setProvisionedUsername("");
    setProvisionedEmail("");
    setIsUsernameCustomized(false);
    setIsEmailCustomized(false);
    setInitialPassword("");
    setShowPassword(false);
    setAdditionalInfo("");
    setHospitalIds([]);
    setAccountCodes([]);
  };

  const applyParsedData = (parsed: UrgentPdfParseResult) => {
    setPdfTempToken(parsed.temp_token);
    setPdfOriginalName(parsed.original_name);
    setParsedMeta({
      originalName: parsed.original_name,
      sizeBytes: parsed.size_bytes,
      parsedOk: parsed.parsed_ok,
      hospitalLabels: parsed.hospital_labels ?? [],
    });
    setWarnings(parsed.warnings ?? []);
    setRequestId(parsed.request_id || "");
    setReqType(parsed.req_type || "ไม่ระบุ");
    setNameTh(parsed.name_th || "");
    setNameEn(parsed.name_en || "");
    setEmployeeId(parsed.employee_id || "");
    setPosition(parsed.position || "");
    setDepartmentAffil(parsed.department_affil || "");
    setDivision(parsed.division || "");
    setDepartment(parsed.department || "");
    setAdditionalInfo(parsed.additional_info || "");
    setHospitalIds(parsed.hospital_ids ?? []);
    setAccountCodes(parsed.account_codes ?? []);
    setIsUsernameCustomized(false);
    setIsEmailCustomized(false);
    setStep("result");
  };

  const parseMutation = useMutation({
    mutationFn: (file: File) => urgentService.parsePdf(file),
    onSuccess: (parsed) => {
      setErrorMsg("");
      applyParsedData(parsed);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "ไม่สามารถอ่านไฟล์ PDF ได้");
    },
  });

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
        pdf_temp_token: pdfTempToken,
        pdf_original_name: pdfOriginalName,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      router.push(`/urgent/${created.id}`);
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "ไม่สามารถบันทึกงานเร่งด่วนได้");
    },
  });

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    setErrorMsg("");
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setErrorMsg("รองรับเฉพาะไฟล์ PDF (.pdf) เท่านั้น");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg("ขนาดไฟล์ต้องไม่เกิน 10 MB");
      return;
    }
    setSelectedFile(file);
  };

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

  const isBusy = parseMutation.isPending || createMutation.isPending;

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <StatusToast
          tone="error"
          message="คุณไม่มีสิทธิ์อัปโหลดไฟล์งานเร่งด่วน"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {(showHeader || step === "result") && (
        <div className="space-y-1">
          {showHeader ? (
            <h1 className="text-lg font-semibold text-foreground">
              {step === "upload"
                ? "อัปโหลด PDF งานเร่งด่วน"
                : "ข้อมูลที่ดึงได้จาก PDF"}
            </h1>
          ) : (
            <h2 className="text-sm font-semibold text-foreground">
              ข้อมูลที่ดึงได้จาก PDF
            </h2>
          )}
          <p className="text-xs text-muted-foreground">
            {step === "upload"
              ? "อัปโหลดแบบฟอร์ม PDF เพื่อให้ระบบดึงข้อมูลผู้ขอสิทธิ์มาแสดงให้ตรวจสอบก่อนบันทึก"
              : "ตรวจสอบและแก้ไขข้อมูลที่ระบบดึงได้จากไฟล์ PDF จากนั้นกดบันทึกงานเร่งด่วน"}
          </p>
        </div>
      )}

      {errorMsg && (
        <StatusToast
          tone="error"
          message={errorMsg}
          onClose={() => setErrorMsg("")}
        />
      )}

      {step === "upload" ? (
        <div className="space-y-4 rounded-xl border border-border bg-card p-6">
          <div
            role="button"
            tabIndex={0}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilePicked(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-md border-2 border-dashed p-10 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isDragging
                ? "border-primary bg-primary/5"
                : "border-border bg-background/50 hover:border-primary"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => {
                handleFilePicked(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-md bg-muted text-primary">
              <UploadCloud className="size-5" />
            </div>
            <p className="text-sm font-semibold text-foreground">
              ลากไฟล์ PDF มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              รองรับไฟล์ .pdf ขนาดไม่เกิน 10 MB
              ระบบจะดึงข้อมูลลงฟอร์มให้ตรวจสอบก่อนบันทึก
            </p>
          </div>

          {selectedFile && (
            <div className="flex items-center justify-between rounded-md border border-border bg-background p-3 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="size-4 shrink-0 text-primary" />
                <span className="truncate font-medium text-foreground">
                  {selectedFile.name}
                </span>
                <span className="shrink-0 font-mono text-muted-foreground">
                  ({(selectedFile.size / 1024).toFixed(1)} KB)
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSelectedFile(null)}
                aria-label="ลบไฟล์ที่เลือก"
                disabled={isBusy}
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link href="/urgent/new" />}
            >
              ข้ามและกรอกข้อมูลเอง
            </Button>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => router.replace(getListReturnUrl("/urgent"))}
              >
                ยกเลิก
              </Button>
              <LoadingButton
                type="button"
                size="sm"
                isLoading={parseMutation.isPending}
                disabled={!selectedFile}
                onClick={() =>
                  selectedFile && parseMutation.mutate(selectedFile)
                }
              >
                <span>ดึงข้อมูลจาก PDF</span>
              </LoadingButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {parsedMeta && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-primary">
                  <FileText className="size-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {parsedMeta.originalName}
                  </p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {(parsedMeta.sizeBytes / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {parsedMeta.parsedOk ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="mr-1 size-3" />
                    อัปโหลดและดึงข้อมูลสำเร็จ
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                  >
                    <AlertTriangle className="mr-1 size-3" />
                    กรุณาตรวจสอบและกรอกเพิ่มเติม
                  </Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={isBusy}
                  onClick={resetUpload}
                >
                  เลือกไฟล์ PDF ใหม่
                </Button>
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                {warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="space-y-5 rounded-xl border border-border bg-card p-6"
          >
            <p className="text-[11px] text-muted-foreground">
              <span className="font-semibold text-destructive">*</span>{" "}
              จำเป็นต้องกรอกอย่างน้อย 1 ช่อง (ชื่อภาษาไทย, ชื่อภาษาอังกฤษ
              หรือรหัสพนักงาน) ส่วนฟิลด์อื่นเว้นว่างและแก้ไขย้อนหลังได้
            </p>

            <div className="space-y-2">
              <div className="space-y-1.5 sm:max-w-sm">
                <Label htmlFor="urgent-upload-request-id" className="text-xs">
                  เลขที่คำขอ
                </Label>
                <Input
                  id="urgent-upload-request-id"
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
                <Label htmlFor="urgent-upload-name-th" className="text-xs">
                  ชื่อ-นามสกุล (ภาษาไทย){" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-upload-name-th"
                  value={nameTh}
                  onChange={(e) => setNameTh(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-upload-name-en" className="text-xs">
                  ชื่อ-นามสกุล (ภาษาอังกฤษ){" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-upload-name-en"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="เช่น Somchai Jaidee"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-upload-emp-id" className="text-xs">
                  รหัสพนักงาน <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-upload-emp-id"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="เช่น 123456"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">ประเภทคำขอ</Label>
                <Select
                  value={reqType}
                  onValueChange={(v) => v && setReqType(v)}
                >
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
                <Label htmlFor="urgent-upload-position" className="text-xs">
                  ตำแหน่ง
                </Label>
                <Input
                  id="urgent-upload-position"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-upload-affil" className="text-xs">
                  สังกัด
                </Label>
                <Input
                  id="urgent-upload-affil"
                  value={departmentAffil}
                  onChange={(e) => setDepartmentAffil(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-upload-division" className="text-xs">
                  ฝ่าย
                </Label>
                <Input
                  id="urgent-upload-division"
                  value={division}
                  onChange={(e) => setDivision(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-upload-department" className="text-xs">
                  แผนก
                </Label>
                <Input
                  id="urgent-upload-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-xs">โรงพยาบาล</Label>
                {parsedMeta && parsedMeta.hospitalLabels.length > 0 && (
                  <span className="text-[11px] text-muted-foreground">
                    พบใน PDF: {parsedMeta.hospitalLabels.join(", ")}
                  </span>
                )}
              </div>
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
              <Label htmlFor="urgent-upload-info" className="text-xs">
                รายละเอียดเพิ่มเติม / หมายเหตุ
              </Label>
              <Textarea
                id="urgent-upload-info"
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
                  รหัสผ่านจะถูกเข้ารหัสด้วย AES-256-GCM
                  และลบอัตโนมัติตามกำหนดเวลา
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="urgent-upload-username" className="text-xs">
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
                    id="urgent-upload-username"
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
                    <Label htmlFor="urgent-upload-email" className="text-xs">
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
                              catalog: adScriptCatalog,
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
                    id="urgent-upload-email"
                    type="email"
                    value={provisionedEmail}
                    onChange={(e) => {
                      setIsEmailCustomized(true);
                      setProvisionedEmail(e.target.value);
                    }}
                    placeholder="เช่น somchai.j@phyathai.com"
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="urgent-upload-password" className="text-xs">
                    รหัสผ่านชั่วคราว
                  </Label>
                  <div className="relative">
                    <Input
                      id="urgent-upload-password"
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
                      aria-label={
                        showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
                      }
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={resetUpload}
              >
                เลือกไฟล์ PDF ใหม่
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => router.replace(getListReturnUrl("/urgent"))}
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
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
