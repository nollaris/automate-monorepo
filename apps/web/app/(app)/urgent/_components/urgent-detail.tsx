"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/providers/auth-provider";
import { urgentService, type UrgentStatus } from "@/lib/api/urgent";
import { urgentKeys } from "@/lib/query-keys";
import { formatThaiDateTime } from "@/lib/date";
import { StatusToast } from "@/components/status-toast";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Spinner } from "@repo/ui/components/spinner";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Link2,
  Trash2,
  Unlink,
  Upload,
  X,
} from "lucide-react";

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
            <h2 className="text-sm font-semibold text-foreground">ข้อมูลคำขอ</h2>
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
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
                <dt className="text-muted-foreground">ประเภทคำขอ</dt>
                <dd className="mt-0.5 text-foreground">{item.req_type}</dd>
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

          <section className="space-y-3 rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <KeyRound className="size-4 text-primary" />
              รหัสผ่านชั่วคราว (AES-256-GCM)
            </h2>

            {!canEdit ? (
              <p className="text-xs text-muted-foreground">
                คุณไม่มีสิทธิ์เข้าถึงรหัสผ่านของงานเร่งด่วน
              </p>
            ) : (
              <div className="space-y-3 text-xs">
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
                  className="flex gap-1.5 border-t border-border pt-3"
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
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
