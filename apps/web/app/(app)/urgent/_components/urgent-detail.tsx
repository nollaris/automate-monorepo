"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { hospitalService } from "@/lib/api/hospitals";
import { urgentService, type UrgentRequestItem, type UrgentStatus } from "@/lib/api/urgent";
import { hospitalKeys, urgentKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { LoadingButton } from "@/components/loading-button";
import { StatusToast } from "@/components/status-toast";
import { RefCheckAlert } from "./ref-check-alert";
import { UrgentAdScriptPanel } from "./urgent-ad-script-panel";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "./urgent-account-helpers";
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
import { Spinner } from "@repo/ui/components/spinner";
import { Textarea } from "@repo/ui/components/textarea";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Link2,
  Pencil,
  Trash2,
  Unlink,
  Upload,
  X,
} from "lucide-react";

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

const STATUS_LABEL: Record<UrgentStatus, string> = {
  pending: "รอดำเนินการ",
  in_progress: "กำลังดำเนินการ",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก",
};

export default function UrgentDetail() {
  const params = useParams<{ id: string }>();
  const urgentId = Number(params.id);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editRequestId, setEditRequestId] = useState("");
  const [editReqType, setEditReqType] = useState("ไม่ระบุ");
  const [editNameTh, setEditNameTh] = useState("");
  const [editNameEn, setEditNameEn] = useState("");
  const [editEmployeeId, setEditEmployeeId] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [editDepartmentAffil, setEditDepartmentAffil] = useState("");
  const [editDivision, setEditDivision] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editProvisionedUsername, setEditProvisionedUsername] = useState("");
  const [editProvisionedEmail, setEditProvisionedEmail] = useState("");
  const [isEditUsernameCustomized, setIsEditUsernameCustomized] = useState(false);
  const [isEditEmailCustomized, setIsEditEmailCustomized] = useState(false);
  const [editAdditionalInfo, setEditAdditionalInfo] = useState("");
  const [editHospitalIds, setEditHospitalIds] = useState<number[]>([]);
  const [editAccountCodes, setEditAccountCodes] = useState<string[]>([]);

  const { data: hospitalsData } = useQuery({
    queryKey: hospitalKeys.list(),
    queryFn: () => hospitalService.listHospitals(),
    staleTime: 5 * 60_000,
    enabled: canEdit && isEditing,
  });
  const hospitals = useMemo(
    () => hospitalsData?.hospitals ?? [],
    [hospitalsData?.hospitals],
  );
  const editSelectedHospitals = useMemo(
    () => hospitals.filter((h) => editHospitalIds.includes(h.id)),
    [hospitals, editHospitalIds],
  );

  useEffect(() => {
    if (!isEditing || isEditUsernameCustomized) return;
    setEditProvisionedUsername(
      deriveUrgentUsername(editNameEn, editEmployeeId),
    );
  }, [isEditing, isEditUsernameCustomized, editNameEn, editEmployeeId]);

  useEffect(() => {
    if (!isEditing || isEditEmailCustomized) return;
    setEditProvisionedEmail(
      deriveUrgentEmail({
        username: editProvisionedUsername,
        requestId: editRequestId,
        hospitals: editSelectedHospitals,
      }),
    );
  }, [
    isEditing,
    isEditEmailCustomized,
    editProvisionedUsername,
    editRequestId,
    editSelectedHospitals,
  ]);

  const startEditing = (current: UrgentRequestItem) => {
    setErrorMsg(null);
    setEditRequestId(current.request_id || "");
    setEditReqType(current.req_type || "ไม่ระบุ");
    setEditNameTh(current.name_th || "");
    setEditNameEn(current.name_en || "");
    setEditEmployeeId(current.employee_id || "");
    setEditPosition(current.position || "");
    setEditDepartmentAffil(current.department_affil || "");
    setEditDivision(current.division || "");
    setEditDepartment(current.department || "");
    setEditProvisionedUsername(current.provisioned_username || "");
    setEditProvisionedEmail(current.provisioned_email || "");
    setIsEditUsernameCustomized(Boolean(current.provisioned_username));
    setIsEditEmailCustomized(Boolean(current.provisioned_email));
    setEditAdditionalInfo(current.additional_info || "");
    setEditHospitalIds(current.hospitals.map((h) => h.id));
    setEditAccountCodes(current.accounts.map((a) => a.code));
    setIsEditing(true);
  };

  // Password local-only transient state (never cached in React Query)
  const [newPassword, setNewPassword] = useState("");
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      setRevealedPassword(null);
    };
  }, []);

  const scheduleAutoHide = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setRevealedPassword(null);
    }, 30_000);
  };

  const { data: item, isLoading, isError, error } = useQuery({
    queryKey: urgentKeys.detail(urgentId),
    queryFn: ({ signal }) => urgentService.getById(urgentId, signal),
    enabled: Number.isFinite(urgentId) && urgentId > 0,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: urgentKeys.detail(urgentId) });
    queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
  };

  const statusMutation = useMutation({
    mutationFn: (status: UrgentStatus) => urgentService.updateStatus(urgentId, status),
    onSuccess: () => {
      setNotice("อัปเดตสถานะเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      urgentService.update(urgentId, {
        request_id: editRequestId.trim() || null,
        req_type: editReqType,
        name_th: editNameTh.trim() || null,
        name_en: editNameEn.trim() || null,
        employee_id: editEmployeeId.trim() || null,
        position: editPosition.trim() || null,
        department_affil: editDepartmentAffil.trim() || null,
        division: editDivision.trim() || null,
        department: editDepartment.trim() || null,
        provisioned_username: editProvisionedUsername.trim() || null,
        provisioned_email: editProvisionedEmail.trim() || null,
        additional_info: editAdditionalInfo.trim() || null,
        hospital_ids: editHospitalIds,
        account_codes: editAccountCodes,
      }),
    onSuccess: () => {
      setIsEditing(false);
      setNotice("บันทึกการแก้ไขข้อมูลเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const uploadPdfMutation = useMutation({
    mutationFn: (file: File) => urgentService.uploadPdf(urgentId, file),
    onSuccess: () => {
      setNotice("อัปโหลดไฟล์ PDF เรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const setPwMutation = useMutation({
    mutationFn: (pw: string) => urgentService.setPassword(urgentId, pw),
    onSuccess: () => {
      setNewPassword("");
      setRevealedPassword(null);
      setNotice("บันทึกรหัสผ่านแบบเข้ารหัสเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const revealPwMutation = useMutation({
    mutationFn: () => urgentService.revealPassword(urgentId),
    onSuccess: (res) => {
      setRevealedPassword(res.password);
      scheduleAutoHide();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const copyPwMutation = useMutation({
    mutationFn: () => urgentService.copyPassword(urgentId),
    onSuccess: async (res) => {
      try {
        await navigator.clipboard.writeText(res.password);
        setNotice("คัดลอกรหัสผ่านแล้ว (บันทึก audit แล้ว)");
      } catch {
        setErrorMsg("เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ");
      }
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const deletePwMutation = useMutation({
    mutationFn: () => urgentService.deletePassword(urgentId),
    onSuccess: () => {
      setRevealedPassword(null);
      setNotice("ลบรหัสผ่านเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const confirmMatchMutation = useMutation({
    mutationFn: (reqId: number) => urgentService.confirmMatch(urgentId, reqId),
    onSuccess: () => {
      setNotice("ยืนยันการจับคู่เรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const rejectMatchMutation = useMutation({
    mutationFn: (reqId: number) => urgentService.rejectMatch(urgentId, reqId),
    onSuccess: () => {
      setNotice("ปฏิเสธรายการแนะนำแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const unlinkMatchMutation = useMutation({
    mutationFn: () => urgentService.unlinkMatch(urgentId),
    onSuccess: () => {
      setNotice("ยกเลิกการจับคู่แล้ว (sync รอบถัดไปจะไม่จับคู่รายการเดิมซ้ำ)");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16 text-xs text-muted-foreground">
        <Spinner className="mr-2 size-4" />
        กำลังโหลดรายละเอียดงานเร่งด่วน...
      </div>
    );
  }

  if (isError || !item) {
    return (
      <div className="space-y-4">
        <Link href="/urgent" className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
          <ArrowLeft className="size-3.5" />
          กลับไปหน้างานเร่งด่วน
        </Link>
        <StatusToast
          tone="error"
          message={error instanceof Error ? error.message : "ไม่พบรายการงานเร่งด่วน"}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/urgent"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" />
            งานเร่งด่วน
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-semibold text-foreground">
              {item.urgent_code}
            </h1>
            <Badge variant={item.status === "completed" ? "default" : "outline"}>
              {STATUS_LABEL[item.status]}
            </Badge>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            {item.status !== "in_progress" && item.status !== "completed" && (
              <Button
                size="sm"
                variant="outline"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate("in_progress")}
              >
                กำลังดำเนินการ
              </Button>
            )}
            {item.status !== "completed" && (
              <Button
                size="sm"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate("completed")}
              >
                <Check data-icon="inline-start" />
                ปิดงาน
              </Button>
            )}
            {item.status === "completed" && isAdmin && (
              <Button
                size="sm"
                variant="outline"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate("pending")}
              >
                เปิดงานใหม่
              </Button>
            )}
          </div>
        )}
      </div>

      {notice && (
        <StatusToast tone="success" message={notice} onClose={() => setNotice(null)} />
      )}
      {errorMsg && (
        <StatusToast tone="error" message={errorMsg} onClose={() => setErrorMsg(null)} />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Left: Request info & Matching */}
        <div className="space-y-5 lg:col-span-2">
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">ข้อมูลคำขอ</h2>
              {canEdit && !isEditing && (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => startEditing(item)}
                >
                  <Pencil data-icon="inline-start" />
                  แก้ไขข้อมูล
                </Button>
              )}
            </div>

            {isEditing ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  setErrorMsg(null);
                  if (
                    !editNameTh.trim() &&
                    !editNameEn.trim() &&
                    !editEmployeeId.trim()
                  ) {
                    setErrorMsg("กรุณากรอกอย่างน้อยชื่อผู้ขอ หรือรหัสพนักงาน");
                    return;
                  }
                  updateMutation.mutate();
                }}
              >
                <p className="text-[11px] text-muted-foreground">
                  <span className="font-semibold text-destructive">*</span>{" "}
                  จำเป็นต้องกรอกอย่างน้อย 1 ช่อง (ชื่อภาษาไทย, ชื่อภาษาอังกฤษ หรือรหัสพนักงาน)
                </p>

                <div className="space-y-2">
                  <div className="space-y-1.5 sm:max-w-sm">
                    <Label htmlFor="urgent-edit-request-id" className="text-xs">
                      Request ID / เลขที่คำขอ (Ref No)
                    </Label>
                    <Input
                      id="urgent-edit-request-id"
                      value={editRequestId}
                      onChange={(e) => setEditRequestId(e.target.value)}
                      placeholder="เช่น ITUPTP-26-00499 (เว้นว่างได้)"
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <RefCheckAlert
                    refNo={editRequestId}
                    excludeUrgentId={urgentId}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-name-th" className="text-xs">
                      ชื่อ-นามสกุล (ไทย){" "}
                      <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="urgent-edit-name-th"
                      value={editNameTh}
                      onChange={(e) => setEditNameTh(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-name-en" className="text-xs">
                      ชื่อ-นามสกุล (อังกฤษ){" "}
                      <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="urgent-edit-name-en"
                      value={editNameEn}
                      onChange={(e) => setEditNameEn(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-emp-id" className="text-xs">
                      รหัสพนักงาน <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="urgent-edit-emp-id"
                      value={editEmployeeId}
                      onChange={(e) => setEditEmployeeId(e.target.value)}
                      className="h-9 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">ประเภทคำขอ</Label>
                    <Select
                      value={editReqType}
                      onValueChange={(v) => v && setEditReqType(v)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue>{editReqType}</SelectValue>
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
                    <Label htmlFor="urgent-edit-position" className="text-xs">
                      ตำแหน่ง
                    </Label>
                    <Input
                      id="urgent-edit-position"
                      value={editPosition}
                      onChange={(e) => setEditPosition(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-affil" className="text-xs">
                      สังกัด
                    </Label>
                    <Input
                      id="urgent-edit-affil"
                      value={editDepartmentAffil}
                      onChange={(e) => setEditDepartmentAffil(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-division" className="text-xs">
                      ฝ่าย
                    </Label>
                    <Input
                      id="urgent-edit-division"
                      value={editDivision}
                      onChange={(e) => setEditDivision(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="urgent-edit-department" className="text-xs">
                      แผนก
                    </Label>
                    <Input
                      id="urgent-edit-department"
                      value={editDepartment}
                      onChange={(e) => setEditDepartment(e.target.value)}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">โรงพยาบาล</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {hospitals.map((h) => {
                      const active = editHospitalIds.includes(h.id);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() =>
                            setEditHospitalIds((prev) =>
                              prev.includes(h.id)
                                ? prev.filter((x) => x !== h.id)
                                : [...prev, h.id],
                            )
                          }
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
                      const active = editAccountCodes.includes(opt.code);
                      return (
                        <button
                          key={opt.code}
                          type="button"
                          onClick={() =>
                            setEditAccountCodes((prev) =>
                              prev.includes(opt.code)
                                ? prev.filter((x) => x !== opt.code)
                                : [...prev, opt.code],
                            )
                          }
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
                  <Label htmlFor="urgent-edit-info" className="text-xs">
                    รายละเอียดเพิ่มเติม / หมายเหตุ
                  </Label>
                  <Textarea
                    id="urgent-edit-info"
                    value={editAdditionalInfo}
                    onChange={(e) => setEditAdditionalInfo(e.target.value)}
                    rows={3}
                    className="text-xs"
                  />
                </div>

                <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <KeyRound className="size-3.5 text-primary" />
                    ข้อมูลบัญชีที่สร้าง (ถ้ามี)
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label
                          htmlFor="urgent-edit-username"
                          className="text-xs"
                        >
                          Username ที่สร้าง
                        </Label>
                        {isEditUsernameCustomized && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditUsernameCustomized(false);
                              setEditProvisionedUsername(
                                deriveUrgentUsername(
                                  editNameEn,
                                  editEmployeeId,
                                ),
                              );
                            }}
                            className="text-[11px] text-primary hover:underline"
                          >
                            สร้างอัตโนมัติ
                          </button>
                        )}
                      </div>
                      <Input
                        id="urgent-edit-username"
                        value={editProvisionedUsername}
                        onChange={(e) => {
                          setIsEditUsernameCustomized(true);
                          setEditProvisionedUsername(e.target.value);
                        }}
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label htmlFor="urgent-edit-email" className="text-xs">
                          Email ที่สร้าง
                        </Label>
                        {isEditEmailCustomized && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditEmailCustomized(false);
                              setEditProvisionedEmail(
                                deriveUrgentEmail({
                                  username: editProvisionedUsername,
                                  requestId: editRequestId,
                                  hospitals: editSelectedHospitals,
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
                        id="urgent-edit-email"
                        type="email"
                        value={editProvisionedEmail}
                        onChange={(e) => {
                          setIsEditEmailCustomized(true);
                          setEditProvisionedEmail(e.target.value);
                        }}
                        placeholder="e.g. somchai.j@phyathai.com"
                        className="h-9 font-mono text-xs"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    รหัสผ่านชั่วคราวสามารถจัดการได้ที่ส่วนด้านล่างสุดของหน้านี้
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={updateMutation.isPending}
                    onClick={() => setIsEditing(false)}
                  >
                    ยกเลิก
                  </Button>
                  <LoadingButton
                    type="submit"
                    size="sm"
                    isLoading={updateMutation.isPending}
                  >
                    <span>บันทึกการแก้ไข</span>
                  </LoadingButton>
                </div>
              </form>
            ) : (
              <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Request ID / เลขที่คำขอ</dt>
                  <dd className="mt-0.5 font-mono font-medium text-foreground">
                    {item.request_id || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ประเภทคำขอ</dt>
                  <dd className="mt-0.5 text-foreground">{item.req_type}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ชื่อ-นามสกุล (ไทย)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{item.name_th || "-"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ชื่อ-นามสกุล (อังกฤษ)</dt>
                  <dd className="mt-0.5 font-medium text-foreground">{item.name_en || "-"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">รหัสพนักงาน</dt>
                  <dd className="mt-0.5 font-mono text-foreground">{item.employee_id || "-"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">ตำแหน่ง / แผนก</dt>
                  <dd className="mt-0.5 text-foreground">
                    {[item.position, item.department].filter(Boolean).join(" / ") || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Username ที่สร้าง</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {item.provisioned_username || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Email ที่สร้าง</dt>
                  <dd className="mt-0.5 font-mono text-foreground">
                    {item.provisioned_email || "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">โรงพยาบาล</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {item.hospitals.length > 0
                      ? item.hospitals.map((h) => (
                          <Badge key={h.id} variant="outline" className="text-[10px]">
                            {h.code} — {h.name_th}
                          </Badge>
                        ))
                      : "-"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">สิทธิ์ที่ขอ</dt>
                  <dd className="mt-1 flex flex-wrap gap-1">
                    {item.accounts.length > 0
                      ? item.accounts.map((a) => (
                          <Badge key={a.code} variant="secondary" className="text-[10px]">
                            {a.code}
                          </Badge>
                        ))
                      : "-"}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-muted-foreground">รายละเอียดเพิ่มเติม</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-foreground">
                    {item.additional_info || "-"}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* Post-sync Match Section */}
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Link2 className="size-4 text-primary" />
                การจับคู่คำขอ Portal
              </h2>
              <Badge variant="outline">
                {item.match_status === "matched"
                  ? "จับคู่แล้ว"
                  : item.match_status === "needs_review"
                    ? "รอตรวจสอบ"
                    : "ยังไม่จับคู่"}
              </Badge>
            </div>

            {item.matched_request ? (
              <div className="space-y-2">
                {item.matched_request.status === "completed" && (
                  <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <p>
                      คำขอ <span className="font-mono font-semibold">{item.matched_request.ref_no}</span>{" "}
                      ดำเนินการเสร็จสิ้นแล้วใน Portal กรุณาตรวจสอบและปิดงานเร่งด่วนหากเรียบร้อยแล้ว
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
                  <div className="space-y-0.5">
                    <Link
                      href={`/requests/${item.matched_request.id}`}
                      className="font-mono font-semibold text-primary hover:underline"
                    >
                      {item.matched_request.ref_no}
                    </Link>
                    <p className="text-muted-foreground">
                      {item.matched_request.name_th || item.matched_request.name_en || "-"} •{" "}
                      {item.matched_request.employee_id || "-"} • {item.matched_request.req_type}
                      {item.matched_request.status ? ` • สถานะ: ${item.matched_request.status}` : ""}
                    </p>
                  </div>
                  {canEdit && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={unlinkMatchMutation.isPending}
                      onClick={() => unlinkMatchMutation.mutate()}
                    >
                      <Unlink data-icon="inline-start" />
                      ยกเลิกการจับคู่
                    </Button>
                  )}
                </div>
              </div>
            ) : item.match_candidates.length > 0 ? (
              <div className="space-y-2">
                {item.match_candidates.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-mono font-semibold text-foreground">
                        {c.ref_no}{" "}
                        <span className="font-sans font-normal text-muted-foreground">
                          (score {c.match_score})
                        </span>
                      </p>
                      <p className="text-muted-foreground">
                        {c.name_th || c.name_en || "-"} • {c.employee_id || "-"} •{" "}
                        {c.hospital_codes} • {c.req_type}
                      </p>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          disabled={confirmMatchMutation.isPending}
                          onClick={() => confirmMatchMutation.mutate(c.request_id)}
                        >
                          <Check data-icon="inline-start" />
                          ยืนยัน
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={rejectMatchMutation.isPending}
                          onClick={() => rejectMatchMutation.mutate(c.request_id)}
                        >
                          <X data-icon="inline-start" />
                          ปฏิเสธ
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                ยังไม่มีคำขอใน Portal ที่ตรงเงื่อนไข ระบบจะจับคู่อัตโนมัติหลังการซิงก์รอบถัดไป
              </p>
            )}
          </section>
        </div>

        {/* Right: PDF & Encrypted Password */}
        <div className="space-y-5">
          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <FileText className="size-4 text-primary" />
              ไฟล์ PDF แนบ
            </h2>

            {item.has_pdf ? (
              <div className="space-y-2 text-xs">
                <p className="truncate font-medium text-foreground">
                  {item.pdf_original_name || "document.pdf"}
                </p>
                <p className="text-muted-foreground">
                  {item.pdf_size_bytes
                    ? `${(item.pdf_size_bytes / 1024).toFixed(1)} KB`
                    : ""}{" "}
                  • {formatThaiDateTime(item.pdf_uploaded_at)}
                </p>
                {canEdit && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="xs"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <a
                          href={urgentService.getPdfUrl(item.id, "inline")}
                          target="_blank"
                          rel="noreferrer"
                        />
                      }
                    >
                      <Eye data-icon="inline-start" />
                      เปิดดู
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <a href={urgentService.getPdfUrl(item.id, "attachment")} />
                      }
                    >
                      <Download data-icon="inline-start" />
                      ดาวน์โหลด
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">ยังไม่มีไฟล์ PDF แนบ</p>
            )}

            {canEdit && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadPdfMutation.mutate(f);
                    e.target.value = "";
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="xs"
                  className="w-full"
                  disabled={uploadPdfMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload data-icon="inline-start" />
                  {item.has_pdf ? "อัปโหลดไฟล์ PDF ใหม่" : "อัปโหลดไฟล์ PDF"}
                </Button>
              </>
            )}
          </section>
        </div>
      </div>

      {/* Bottom section: Account Credentials (Username, Email, Encrypted Password) */}
      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="space-y-1">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <KeyRound className="size-4 text-primary" />
            ข้อมูลบัญชีที่สร้างและรหัสผ่านชั่วคราว (AES-256-GCM)
          </h2>
          <p className="text-[11px] text-muted-foreground">
            รหัสผ่านจะถูกเข้ารหัสด้วย AES-256-GCM และลบอัตโนมัติตามกำหนดเวลา
          </p>
        </div>

        <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Username ที่สร้าง</dt>
            <dd className="mt-0.5 font-mono font-medium text-foreground">
              {item.provisioned_username || "-"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Email ที่สร้าง</dt>
            <dd className="mt-0.5 font-mono font-medium text-foreground">
              {item.provisioned_email || "-"}
            </dd>
          </div>
        </dl>

        {!canEdit ? (
          <p className="text-xs text-muted-foreground">
            คุณไม่มีสิทธิ์เข้าถึงรหัสผ่านของงานเร่งด่วน
          </p>
        ) : (
          <div className="space-y-3 border-t border-border pt-4 text-xs">
            {item.has_password ? (
              <>
                <div className="rounded-md border border-border bg-muted/40 px-3 py-2 font-mono text-sm">
                  {revealedPassword ?? "••••••••••••"}
                </div>
                {item.password_expires_at && (
                  <p className="text-[11px] text-muted-foreground">
                    ลบอัตโนมัติ: {formatThaiDateTime(item.password_expires_at)}
                  </p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={revealPwMutation.isPending}
                    onClick={() => {
                      if (revealedPassword) {
                        setRevealedPassword(null);
                      } else {
                        revealPwMutation.mutate();
                      }
                    }}
                  >
                    {revealedPassword ? (
                      <>
                        <EyeOff data-icon="inline-start" />
                        ซ่อน
                      </>
                    ) : (
                      <>
                        <Eye data-icon="inline-start" />
                        ดู
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={copyPwMutation.isPending}
                    onClick={() => copyPwMutation.mutate()}
                  >
                    <Copy data-icon="inline-start" />
                    คัดลอก
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={deletePwMutation.isPending}
                    onClick={() => deletePwMutation.mutate()}
                  >
                    <Trash2 data-icon="inline-start" />
                    ลบ
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                {item.password_purged_at
                  ? `ลบรหัสผ่านแล้วเมื่อ ${formatThaiDateTime(item.password_purged_at)}`
                  : "ยังไม่ได้ตั้งรหัสผ่าน"}
              </p>
            )}

            <form
              className="flex gap-1.5 border-t border-border pt-3 sm:max-w-md"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newPassword.trim()) return;
                setPwMutation.mutate(newPassword);
              }}
            >
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={
                  item.has_password ? "ตั้งรหัสผ่านใหม่..." : "ระบุรหัสผ่านชั่วคราว..."
                }
                autoComplete="new-password"
                className="h-8 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!newPassword.trim() || setPwMutation.isPending}
              >
                บันทึก
              </Button>
            </form>

            <div className="pt-2">
              <UrgentAdScriptPanel
                requestId={item.request_id}
                nameTh={item.name_th}
                nameEn={item.name_en}
                employeeId={item.employee_id}
                position={item.position}
                department={item.department}
                division={item.division}
                hospitals={item.hospitals}
                accountCodes={item.accounts.map((a) => a.code)}
                username={item.provisioned_username}
                password={revealedPassword ?? newPassword}
              />
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
