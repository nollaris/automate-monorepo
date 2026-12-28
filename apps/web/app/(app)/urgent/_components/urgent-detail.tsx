"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { useBreadcrumbLabel } from "@/providers/breadcrumb-provider";
import { hospitalService } from "@/lib/api/hospitals";
import {
  urgentService,
  type UrgentRequestItem,
  type UrgentStatus,
} from "@/lib/api/urgent";
import { hospitalKeys, urgentKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { StatusToast } from "@/components/status-toast";
import { UrgentAdScriptPanel } from "./urgent-ad-script-panel";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "./urgent-account-helpers";
import { UrgentCredentialsCard } from "./urgent-credentials-card";
import { URGENT_MATCH_META, URGENT_STATUS_META } from "./urgent-detail-helpers";
import { UrgentInfoCard, type UrgentEditFormState } from "./urgent-info-card";
import { UrgentMatchingCard } from "./urgent-matching-card";
import { UrgentSidebar } from "./urgent-sidebar";
import { UrgentDetailSkeleton } from "./urgent-skeleton";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { cn } from "@repo/ui/lib/utils";
import { AlertTriangle, Check, Copy, ExternalLink } from "lucide-react";

const INITIAL_EDIT_FORM: UrgentEditFormState = {
  requestId: "",
  reqType: "ไม่ระบุ",
  nameTh: "",
  nameEn: "",
  employeeId: "",
  position: "",
  departmentAffil: "",
  division: "",
  department: "",
  provisionedUsername: "",
  provisionedEmail: "",
  isUsernameCustomized: false,
  isEmailCustomized: false,
  additionalInfo: "",
  hospitalIds: [],
  accountCodes: [],
};

export default function UrgentDetail({
  initialItem,
}: {
  initialItem?: UrgentRequestItem;
} = {}) {
  const params = useParams<{ id: string }>();
  const urgentId = Number(params.id);
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const canEdit = user?.role === "admin" || user?.role === "operator";
  const isAdmin = user?.role === "admin";

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Edit mode state
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] =
    useState<UrgentEditFormState>(INITIAL_EDIT_FORM);

  const patchEditForm = (patch: Partial<UrgentEditFormState>) => {
    setEditForm((prev) => ({ ...prev, ...patch }));
  };

  const handleCopy = async (text: string, key: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setErrorMsg("เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ");
    }
  };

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
    () => hospitals.filter((h) => editForm.hospitalIds.includes(h.id)),
    [hospitals, editForm.hospitalIds],
  );

  useEffect(() => {
    if (!isEditing || editForm.isUsernameCustomized) return;
    const derived = deriveUrgentUsername(editForm.nameEn, editForm.employeeId);
    setEditForm((prev) =>
      prev.provisionedUsername === derived
        ? prev
        : { ...prev, provisionedUsername: derived },
    );
  }, [
    isEditing,
    editForm.isUsernameCustomized,
    editForm.nameEn,
    editForm.employeeId,
  ]);

  useEffect(() => {
    if (!isEditing || editForm.isEmailCustomized) return;
    const derived = deriveUrgentEmail({
      username: editForm.provisionedUsername,
      requestId: editForm.requestId,
      hospitals: editSelectedHospitals,
    });
    setEditForm((prev) =>
      prev.provisionedEmail === derived
        ? prev
        : { ...prev, provisionedEmail: derived },
    );
  }, [
    isEditing,
    editForm.isEmailCustomized,
    editForm.provisionedUsername,
    editForm.requestId,
    editSelectedHospitals,
  ]);

  const startEditing = (current: UrgentRequestItem) => {
    setErrorMsg(null);
    setEditForm({
      requestId: current.request_id || "",
      reqType: current.req_type || "ไม่ระบุ",
      nameTh: current.name_th || "",
      nameEn: current.name_en || "",
      employeeId: current.employee_id || "",
      position: current.position || "",
      departmentAffil: current.department_affil || "",
      division: current.division || "",
      department: current.department || "",
      provisionedUsername: current.provisioned_username || "",
      provisionedEmail: current.provisioned_email || "",
      isUsernameCustomized: Boolean(current.provisioned_username),
      isEmailCustomized: Boolean(current.provisioned_email),
      additionalInfo: current.additional_info || "",
      hospitalIds: current.hospitals.map((h) => h.id),
      accountCodes: current.accounts.map((a) => a.code),
    });
    setIsEditing(true);
  };

  // Password local-only transient state (never cached in React Query)
  const [newPassword, setNewPassword] = useState("");
  const [revealedPassword, setRevealedPassword] = useState<string | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      setRevealedPassword(null);
    };
  }, []);

  const scheduleAutoHide = () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setRevealedPassword(null);
    }, 30_000);
  };

  const {
    data: item,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: urgentKeys.detail(urgentId),
    queryFn: ({ signal }) => urgentService.getById(urgentId, signal),
    initialData: initialItem,
    enabled: Number.isFinite(urgentId) && urgentId > 0,
  });

  useBreadcrumbLabel(item?.urgent_code, {
    isError: isError || (!isLoading && !item),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: urgentKeys.detail(urgentId) });
    queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
  };

  const statusMutation = useMutation({
    mutationFn: (status: UrgentStatus) =>
      urgentService.updateStatus(urgentId, status),
    onSuccess: () => {
      setNotice("อัปเดตสถานะเรียบร้อยแล้ว");
      invalidate();
    },
    onError: (err: Error) => setErrorMsg(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      urgentService.update(urgentId, {
        request_id: editForm.requestId.trim() || null,
        req_type: editForm.reqType,
        name_th: editForm.nameTh.trim() || null,
        name_en: editForm.nameEn.trim() || null,
        employee_id: editForm.employeeId.trim() || null,
        position: editForm.position.trim() || null,
        department_affil: editForm.departmentAffil.trim() || null,
        division: editForm.division.trim() || null,
        department: editForm.department.trim() || null,
        provisioned_username: editForm.provisionedUsername.trim() || null,
        provisioned_email: editForm.provisionedEmail.trim() || null,
        additional_info: editForm.additionalInfo.trim() || null,
        hospital_ids: editForm.hospitalIds,
        account_codes: editForm.accountCodes,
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
    return <UrgentDetailSkeleton />;
  }

  if (isError || !item) {
    return (
      <div className="space-y-4">
        <StatusToast
          tone="error"
          message={
            error instanceof Error ? error.message : "ไม่พบรายการงานเร่งด่วน"
          }
        />
      </div>
    );
  }

  const statusMeta = URGENT_STATUS_META[item.status];
  const matchMeta = URGENT_MATCH_META[item.match_status];
  const showPortalCompletedAlert =
    item.matched_request?.status === "completed" && item.status !== "completed";

  const summaryParts = [
    item.name_th || item.name_en,
    item.request_id,
    item.created_at
      ? `สร้างเมื่อ ${formatThaiDateTime(item.created_at)}`
      : null,
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-xl font-semibold tracking-tight text-foreground">
              {item.urgent_code}
            </h1>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => handleCopy(item.urgent_code, "urgent_code")}
              title="คัดลอกรหัสงานเร่งด่วน"
              aria-label="คัดลอกรหัสงานเร่งด่วน"
            >
              {copiedKey === "urgent_code" ? (
                <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="size-3.5 text-muted-foreground" />
              )}
            </Button>
            <Badge variant="outline" className={statusMeta.badgeClass}>
              <span
                className={cn("size-1.5 rounded-full", statusMeta.dotClass)}
                aria-hidden="true"
              />
              {statusMeta.label}
            </Badge>
            <Badge variant="outline" className={matchMeta.badgeClass}>
              {matchMeta.label}
            </Badge>
          </div>
          {summaryParts.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {summaryParts.join(" • ")}
            </p>
          )}
        </div>

        {canEdit && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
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
      </header>

      {notice && (
        <StatusToast
          tone="success"
          message={notice}
          onClose={() => setNotice(null)}
        />
      )}
      {errorMsg && (
        <StatusToast
          tone="error"
          message={errorMsg}
          onClose={() => setErrorMsg(null)}
        />
      )}

      {showPortalCompletedAlert && item.matched_request && (
        <Alert className="border-amber-500/40 bg-amber-500/10 text-amber-900 dark:border-amber-400/35 dark:bg-amber-400/10 dark:text-amber-200">
          <AlertTriangle className="size-4 text-amber-700 dark:text-amber-300" />
          <AlertTitle className="text-xs font-semibold">
            คำขอใน Portal ดำเนินการเสร็จสิ้นแล้ว
          </AlertTitle>
          <AlertDescription className="text-xs text-amber-800/90 dark:text-amber-200/90">
            คำขอ{" "}
            <Link
              href={`/requests/${item.matched_request.id}`}
              className="inline-flex items-center gap-0.5 font-mono font-semibold underline hover:opacity-80"
            >
              {item.matched_request.ref_no}
              <ExternalLink className="size-3" />
            </Link>{" "}
            ถูกปิดงานใน Portal แล้ว
            กรุณาตรวจสอบและปิดงานเร่งด่วนนี้หากเรียบร้อยแล้ว
          </AlertDescription>
        </Alert>
      )}

      {/* Main two-column layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <UrgentInfoCard
            item={item}
            urgentId={urgentId}
            canEdit={canEdit}
            isEditing={isEditing}
            isSaving={updateMutation.isPending}
            form={editForm}
            hospitals={hospitals}
            selectedHospitals={editSelectedHospitals}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            onStartEdit={() => startEditing(item)}
            onCancelEdit={() => setIsEditing(false)}
            onSubmitEdit={() => {
              setErrorMsg(null);
              if (
                !editForm.nameTh.trim() &&
                !editForm.nameEn.trim() &&
                !editForm.employeeId.trim()
              ) {
                setErrorMsg("กรุณากรอกอย่างน้อยชื่อผู้ขอ หรือรหัสพนักงาน");
                return;
              }
              updateMutation.mutate();
            }}
            onFormChange={patchEditForm}
          />

          <UrgentCredentialsCard
            item={item}
            canEdit={canEdit}
            copiedKey={copiedKey}
            onCopy={handleCopy}
            revealedPassword={revealedPassword}
            newPassword={newPassword}
            onNewPasswordChange={setNewPassword}
            isSettingPassword={setPwMutation.isPending}
            isRevealingPassword={revealPwMutation.isPending}
            isCopyingPassword={copyPwMutation.isPending}
            isDeletingPassword={deletePwMutation.isPending}
            onSetPassword={(pw) => setPwMutation.mutate(pw)}
            onToggleRevealPassword={() => {
              if (revealedPassword) {
                setRevealedPassword(null);
              } else {
                revealPwMutation.mutate();
              }
            }}
            onCopyPassword={() => copyPwMutation.mutate()}
            onDeletePassword={() => deletePwMutation.mutate()}
          />

          {canEdit && (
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
          )}
        </div>

        <aside className="space-y-4 lg:col-span-4 lg:sticky lg:top-4 lg:self-start">
          <UrgentSidebar
            item={item}
            canEdit={canEdit}
            isUploadingPdf={uploadPdfMutation.isPending}
            onUploadPdf={(file) => uploadPdfMutation.mutate(file)}
          />

          <UrgentMatchingCard
            item={item}
            canEdit={canEdit}
            isConfirming={confirmMatchMutation.isPending}
            isRejecting={rejectMatchMutation.isPending}
            isUnlinking={unlinkMatchMutation.isPending}
            onConfirmMatch={(reqId) => confirmMatchMutation.mutate(reqId)}
            onRejectMatch={(reqId) => rejectMatchMutation.mutate(reqId)}
            onUnlinkMatch={() => unlinkMatchMutation.mutate()}
          />
        </aside>
      </div>
    </div>
  );
}
