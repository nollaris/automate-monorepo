"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppDialog } from "@/components/app-dialog";
import { LoadingButton } from "@/components/loading-button";
import { StatusToast } from "@/components/status-toast";
import { hospitalService } from "@/lib/api/hospitals";
import { urgentService, type UrgentPdfParseResult } from "@/lib/api/urgent";
import { hospitalKeys, urgentKeys } from "@/lib/query-keys";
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
import { AlertTriangle, FileText, UploadCloud, X } from "lucide-react";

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

interface UrgentCreateDialogProps {
  isOpen: boolean;
  initialMode?: "pdf" | "manual";
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function UrgentCreateDialog({
  isOpen,
  initialMode = "pdf",
  onClose,
  onSuccess,
}: UrgentCreateDialogProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<"upload" | "form">(
    initialMode === "manual" ? "form" : "upload",
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  // Form fields
  const [pdfTempToken, setPdfTempToken] = useState<string | null>(null);
  const [pdfOriginalName, setPdfOriginalName] = useState<string | null>(null);
  const [reqType, setReqType] = useState<string>("ไม่ระบุ");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [position, setPosition] = useState("");
  const [departmentAffil, setDepartmentAffil] = useState("");
  const [division, setDivision] = useState("");
  const [department, setDepartment] = useState("");
  const [provisionedUsername, setProvisionedUsername] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");
  const [hospitalIds, setHospitalIds] = useState<number[]>([]);
  const [accountCodes, setAccountCodes] = useState<string[]>([]);

  const { data: hospitalsData } = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    staleTime: 5 * 60_000,
    enabled: isOpen,
  });

  const hospitals = hospitalsData?.hospitals ?? [];

  const resetAll = (nextMode: "pdf" | "manual" = initialMode) => {
    setStep(nextMode === "manual" ? "form" : "upload");
    setSelectedFile(null);
    setErrorMsg("");
    setWarnings([]);
    setPdfTempToken(null);
    setPdfOriginalName(null);
    setReqType("ไม่ระบุ");
    setNameTh("");
    setNameEn("");
    setEmployeeId("");
    setPosition("");
    setDepartmentAffil("");
    setDivision("");
    setDepartment("");
    setProvisionedUsername("");
    setAdditionalInfo("");
    setHospitalIds([]);
    setAccountCodes([]);
  };

  const applyParsedData = (parsed: UrgentPdfParseResult) => {
    setPdfTempToken(parsed.temp_token);
    setPdfOriginalName(parsed.original_name);
    setWarnings(parsed.warnings ?? []);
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
    setStep("form");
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
        req_type: reqType,
        name_th: nameTh.trim() || null,
        name_en: nameEn.trim() || null,
        employee_id: employeeId.trim() || null,
        position: position.trim() || null,
        department_affil: departmentAffil.trim() || null,
        division: division.trim() || null,
        department: department.trim() || null,
        provisioned_username: provisionedUsername.trim() || null,
        additional_info: additionalInfo.trim() || null,
        hospital_ids: hospitalIds,
        account_codes: accountCodes,
        pdf_temp_token: pdfTempToken,
        pdf_original_name: pdfOriginalName,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      onSuccess(`สร้างงานเร่งด่วน ${created.urgent_code} เรียบร้อยแล้ว`);
      resetAll();
      onClose();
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

  return (
    <AppDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isBusy) {
          resetAll();
          onClose();
        }
      }}
      preventDismiss={isBusy}
      title={
        <div className="flex items-center gap-2">
          <div className="flex size-6 items-center justify-center rounded bg-muted text-foreground">
            <UploadCloud className="size-3.5" />
          </div>
          <span>
            {step === "upload"
              ? "อัปโหลด PDF งานเร่งด่วน"
              : "ตรวจสอบและบันทึกงานเร่งด่วน"}
          </span>
        </div>
      }
      maxWidth="2xl"
    >
      <div className="space-y-4">
        {errorMsg && <StatusToast tone="error" message={errorMsg} />}

        {step === "upload" ? (
          <div className="space-y-3.5">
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
              className={`cursor-pointer rounded-md border-2 border-dashed p-6 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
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
              <div className="mx-auto mb-2 flex size-9 items-center justify-center rounded-md bg-muted text-primary">
                <FileText className="size-4.5" />
              </div>
              <p className="text-xs font-semibold text-foreground">
                ลากไฟล์ PDF มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                รองรับไฟล์ .pdf ขนาดไม่เกิน 10 MB ระบบจะดึงข้อมูลลงฟอร์มให้ตรวจสอบก่อนบันทึก
              </p>
            </div>

            {selectedFile && (
              <div className="flex items-center justify-between rounded-md border border-border bg-background p-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="size-3.5 shrink-0 text-primary" />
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
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  resetAll();
                  onClose();
                  router.push("/urgent/new");
                }}
                disabled={isBusy}
              >
                ข้ามและกรอกข้อมูลเอง
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    resetAll();
                    onClose();
                  }}
                  disabled={isBusy}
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
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {warnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <div className="space-y-0.5">
                  {warnings.map((w, i) => (
                    <p key={i}>{w}</p>
                  ))}
                </div>
              </div>
            )}

            {pdfOriginalName && (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs">
                <FileText className="size-3.5 text-primary" />
                <span className="truncate font-medium">
                  ไฟล์แนบ: {pdfOriginalName}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="urgent-name-th" className="text-xs">
                  ชื่อ-นามสกุล (ภาษาไทย)
                </Label>
                <Input
                  id="urgent-name-th"
                  value={nameTh}
                  onChange={(e) => setNameTh(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="urgent-name-en" className="text-xs">
                  ชื่อ-นามสกุล (ภาษาอังกฤษ)
                </Label>
                <Input
                  id="urgent-name-en"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  placeholder="e.g. Somchai Jaidee"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="urgent-emp-id" className="text-xs">
                  รหัสพนักงาน
                </Label>
                <Input
                  id="urgent-emp-id"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder="เช่น 123456"
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">ประเภทคำขอ</Label>
                <Select
                  value={reqType}
                  onValueChange={(v) => v && setReqType(v)}
                >
                  <SelectTrigger className="h-8 text-xs">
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
              <div className="space-y-1">
                <Label htmlFor="urgent-position" className="text-xs">
                  ตำแหน่ง
                </Label>
                <Input
                  id="urgent-position"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="urgent-department" className="text-xs">
                  แผนก
                </Label>
                <Input
                  id="urgent-department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="urgent-username" className="text-xs">
                  Username ที่สร้าง (ถ้ามี)
                </Label>
                <Input
                  id="urgent-username"
                  value={provisionedUsername}
                  onChange={(e) => setProvisionedUsername(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">โรงพยาบาล</Label>
              <div className="flex flex-wrap gap-1.5">
                {hospitals.map((h) => {
                  const active = hospitalIds.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => toggleHospital(h.id)}
                      className={`rounded border px-2 py-1 text-xs transition ${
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

            <div className="space-y-1.5">
              <Label className="text-xs">สิทธิ์ที่ขอ</Label>
              <div className="flex flex-wrap gap-1.5">
                {ACCOUNT_OPTIONS.map((opt) => {
                  const active = accountCodes.includes(opt.code);
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => toggleAccount(opt.code)}
                      className={`rounded border px-2 py-1 text-xs transition ${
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

            <div className="space-y-1">
              <Label htmlFor="urgent-info" className="text-xs">
                รายละเอียดเพิ่มเติม / หมายเหตุ
              </Label>
              <Textarea
                id="urgent-info"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                rows={2}
                className="text-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStep("upload")}
                disabled={isBusy}
              >
                กลับไปเลือก PDF
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    resetAll();
                    onClose();
                  }}
                  disabled={isBusy}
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
        )}
      </div>
    </AppDialog>
  );
}
