"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestService } from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { getListReturnUrl } from "@/lib/list-return-url";
import { generateRandomPassword } from "@/lib/password";
import {
  generateUsernameCandidates,
  isMissingOrNoData,
} from "../_lib/username";
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem, RequestRecord } from "@/types/domain";
import { useAuth } from "@/providers/auth-provider";
import { useBreadcrumbLabel } from "@/providers/breadcrumb-provider";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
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
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { Label } from "@repo/ui/components/label";
import { RequestDetailSkeleton } from "./requests-skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { cn } from "@repo/ui/lib/utils";
import { StatusToast } from "@/components/status-toast";
import {
  ENTITLEMENT_SCOPES,
  type EntitlementScopeKey,
} from "@/components/scope-badges";
import { StatusConfirmModal } from "./status-confirm-modal";
import { AuditTrailCard } from "./audit-trail-card";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  isVpnRequest,
  resolveBranchMetadataForRecord,
  shouldCreateAdAccount,
} from "@/lib/adscript";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  RotateCcw,
  RotateCw,
  Shield,
  Terminal,
  User as UserIcon,
} from "lucide-react";

const ENTITLEMENT_CARD_META: Record<
  EntitlementScopeKey,
  {
    description: string;
    cardClass: string;
    iconBoxClass: string;
    titleClass: string;
    descClass: string;
  }
> = {
  ad: {
    description: "บัญชีเข้าใช้งานระบบเครือข่ายและเครื่องคอมพิวเตอร์",
    cardClass:
      "border-blue-500/25 bg-blue-500/5 dark:border-blue-400/25 dark:bg-blue-400/10",
    iconBoxClass:
      "bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300",
    titleClass: "text-blue-950 dark:text-blue-100",
    descClass: "text-blue-700/80 dark:text-blue-300/80",
  },
  email: {
    description: "อีเมลองค์กรสำหรับติดต่อประสานงาน",
    cardClass:
      "border-violet-500/25 bg-violet-500/5 dark:border-violet-400/25 dark:bg-violet-400/10",
    iconBoxClass:
      "bg-violet-500/15 text-violet-700 dark:bg-violet-400/20 dark:text-violet-300",
    titleClass: "text-violet-950 dark:text-violet-100",
    descClass: "text-violet-700/80 dark:text-violet-300/80",
  },
  internet: {
    description: "สิทธิ์เชื่อมต่ออินเทอร์เน็ตภายในเครือข่ายโรงพยาบาล",
    cardClass:
      "border-emerald-500/25 bg-emerald-500/5 dark:border-emerald-400/25 dark:bg-emerald-400/10",
    iconBoxClass:
      "bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300",
    titleClass: "text-emerald-950 dark:text-emerald-100",
    descClass: "text-emerald-700/80 dark:text-emerald-300/80",
  },
  webapp: {
    description: "สิทธิ์เข้าใช้งานระบบภายในและเว็บแอปพลิเคชันภายนอก",
    cardClass:
      "border-amber-500/25 bg-amber-500/5 dark:border-amber-400/25 dark:bg-amber-400/10",
    iconBoxClass:
      "bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300",
    titleClass: "text-amber-950 dark:text-amber-100",
    descClass: "text-amber-700/80 dark:text-amber-300/80",
  },
  vpn: {
    description: "สิทธิ์เชื่อมต่อ VPN สำหรับรังสีแพทย์และงานระยะไกล",
    cardClass:
      "border-rose-500/25 bg-rose-500/5 dark:border-rose-400/25 dark:bg-rose-400/10",
    iconBoxClass:
      "bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-300",
    titleClass: "text-rose-950 dark:text-rose-100",
    descClass: "text-rose-700/80 dark:text-rose-300/80",
  },
};

export interface RequestDetailViewProps {
  refNoOverride?: string;
  initialRecord?: RequestRecord | null;
  initialAuditTrails?: RequestAuditTrailItem[];
  onStatusUpdated?: (refNo: string, newStatus: "pending" | "completed") => void;
  isInline?: boolean;
}

export default function RequestDetailPage({
  refNoOverride,
  initialRecord,
  initialAuditTrails,
  onStatusUpdated,
  isInline = false,
}: RequestDetailViewProps = {}) {
  const params = useParams();
  const rawRefNo = refNoOverride || (params?.id as string | undefined);
  const ref_no = rawRefNo ? decodeURIComponent(rawRefNo) : "";

  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [recordOverride, setRecordOverride] = useState<RequestRecord | null>(
    initialRecord || null,
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isStatusHistoryOpen, setIsStatusHistoryOpen] = useState(false);
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [activeScriptTab, setActiveScriptTab] = useState<
    "ad" | "email" | "exchange"
  >("ad");
  const [isStatusConfirmOpen, setIsStatusConfirmOpen] = useState(false);
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [statusSuccess, setStatusSuccess] = useState("");
  const initializedRefNo = useRef<string>("");

  const canEdit = user?.role === "admin" || user?.role === "operator";

  const detailQuery = useQuery({
    queryKey: requestKeys.detail(ref_no),
    queryFn: ({ signal }) => requestService.getRequest(ref_no, signal),
    enabled: !initialRecord && !!ref_no,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const record = initialRecord
    ? recordOverride || initialRecord
    : (detailQuery.data?.record ?? null);
  const loading = !initialRecord && !!ref_no && detailQuery.isLoading;
  useBreadcrumbLabel(record?.["Ref No"], {
    isError: Boolean(!loading && !record),
  });
  const targetAuditRef = record?.["Ref No"] || ref_no;

  const auditTrailsQuery = useQuery({
    queryKey: requestKeys.auditTrails(targetAuditRef),
    queryFn: ({ signal }) =>
      requestService.getAuditTrails(targetAuditRef, signal),
    initialData: initialAuditTrails,
    enabled: !!targetAuditRef,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const auditTrails: RequestAuditTrailItem[] = Array.isArray(
    auditTrailsQuery.data,
  )
    ? auditTrailsQuery.data
    : [];
  const auditTrailsLoading = auditTrailsQuery.isLoading;

  useEffect(() => {
    setRecordOverride(initialRecord || null);
  }, [initialRecord]);

  useEffect(() => {
    if (!record) return;
    const recKey = record["Ref No"] || ref_no;
    if (initializedRefNo.current === recKey) return;
    initializedRefNo.current = recKey;

    const cands = generateUsernameCandidates(
      record["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      record["รหัสพนักงานผู้ขอ"],
    );
    setUsername(cands[0] || "");
    setPassword((prev) => prev || generateRandomPassword(8));
    const needsAd = shouldCreateAdAccount(record);
    const needsVpn = isVpnRequest(record);
    const needsEmail =
      (record["E-mail (มีค่าใช้จ่าย)"] || "").trim().toUpperCase() === "Y" ||
      needsVpn;
    setActiveScriptTab(needsAd ? "ad" : needsEmail ? "email" : "ad");
  }, [record, ref_no]);

  const toggleStatusMutation = useMutation({
    mutationFn: (targetRefNo: string) =>
      requestService.toggleStatus(targetRefNo),
  });

  if (loading) {
    return <RequestDetailSkeleton />;
  }

  if (!record) {
    return (
      <Card>
        <CardContent>
          <Empty className="py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <AlertTriangle />
              </EmptyMedia>
              <EmptyTitle>ไม่พบข้อมูลคำขอ</EmptyTitle>
              <EmptyDescription className="font-mono">
                {detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : `เลขที่คำขอ: ${ref_no}`}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const isCompleted = record.status === "completed";

  const handleToggle = () => {
    if (!record["Ref No"] || isSubmittingStatus) return;
    setStatusError("");
    setIsStatusConfirmOpen(true);
  };

  const handleConfirmToggle = async (targetRefNo: string): Promise<void> => {
    if (isSubmittingStatus) return;
    setIsSubmittingStatus(true);
    setStatusError("");
    setStatusSuccess("");

    try {
      const res = await toggleStatusMutation.mutateAsync(targetRefNo);
      const nextStatus = res.status as "pending" | "completed";
      const applyConfirmed = (prev: RequestRecord): RequestRecord => ({
        ...prev,
        status: nextStatus,
        completed_by: res.completed_by ?? null,
        completed_by_username: res.completed_by_username ?? null,
        completed_at: res.completed_at ?? null,
      });

      queryClient.setQueryData<{
        record: RequestRecord;
        columns: string[];
      }>(requestKeys.detail(targetRefNo), (prev) =>
        prev?.record ? { ...prev, record: applyConfirmed(prev.record) } : prev,
      );
      if (initialRecord) {
        setRecordOverride((prev) =>
          prev ? applyConfirmed(prev) : applyConfirmed(initialRecord),
        );
      }
      if (onStatusUpdated) {
        onStatusUpdated(targetRefNo, nextStatus);
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: requestKeys.detail(targetRefNo),
        }),
        queryClient.invalidateQueries({
          queryKey: requestKeys.auditTrails(targetRefNo),
        }),
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
      ]);

      setIsStatusConfirmOpen(false);

      if (nextStatus === "completed") {
        setStatusSuccess("ดำเนินการเสร็จสิ้นแล้ว");
        if (!isInline) {
          try {
            sessionStorage.setItem(
              "request_action_notice",
              "ดำเนินการเสร็จสิ้นแล้ว",
            );
          } catch {
            // Ignore storage restrictions
          }
          router.replace(getListReturnUrl("/history"));
          router.refresh();
        }
      } else {
        setStatusSuccess("เปิดคำขอใหม่เรียบร้อยแล้ว");
        router.refresh();
      }
    } catch (err: unknown) {
      setIsStatusConfirmOpen(false);
      setStatusError(
        err instanceof Error && err.message
          ? err.message
          : "ไม่สามารถเปลี่ยนสถานะได้ กรุณาลองใหม่อีกครั้ง",
      );
    } finally {
      setIsSubmittingStatus(false);
    }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const department =
    [record["แผนก"], record["ฝ่าย"]]
      .find((v) => !isMissingOrNoData(v))
      ?.trim() || "";
  const displayName = record["ชื่อผู้ขอ (ภาษาอังกฤษ)"];
  const adRequested = shouldCreateAdAccount(record);
  const vpnRequested = isVpnRequest(record);
  const hasEmailFlag =
    (record["E-mail (มีค่าใช้จ่าย)"] || "").trim().toUpperCase() === "Y";
  const emailRequested = hasEmailFlag || vpnRequested;
  const exchangeHybridRequested = hasEmailFlag && !vpnRequested;
  const submitterNameTh = (record["ชื่อผู้เขียน (ภาษาไทย)"] || "").trim();
  const submitterNameEn = (record["ชื่อผู้เขียน (ภาษาอังกฤษ)"] || "").trim();
  const submitterEmpId = (record["รหัสพนักงานผู้เขียน"] || "").trim();
  const hasSubmitter = Boolean(
    submitterNameTh || submitterNameEn || submitterEmpId,
  );
  const proxyParseWarning = (record.proxy_parse_warning || "").trim();

  const rawAdditionalNotes = record["ข้อมูลเพิ่มเติม"] || "";
  const additionalNotes = rawAdditionalNotes
    .replace(/\s*\(\s*ยื่นคำขอแทนโดย\s*:[\s\S]*$/u, "")
    .replace(/^\s*ยื่นคำขอแทนโดย\s*:[^\n]*\n?/gmu, "")
    .trim();
  const hasAdditionalNotes = Boolean(
    additionalNotes && !isMissingOrNoData(additionalNotes),
  );

  let standardScript = "";
  let standardScriptError = "";
  if (adRequested) {
    if (!username) {
      standardScript =
        "# Select or enter a username above to generate the AD script.";
    } else {
      try {
        standardScript = generateAdScript({
          record,
          username,
          displayName: displayName || "",
          department: department || "",
          password,
        });
      } catch (err: unknown) {
        standardScriptError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  let emailScript = "";
  let emailScriptError = "";
  let exchangeHybridScript = "";
  let exchangeHybridScriptError = "";
  if (emailRequested) {
    if (!username) {
      emailScript =
        "# Select or enter a username above to generate the Email script.";
      exchangeHybridScript =
        "# Select or enter a username above to generate the Exchange Hybrid command.";
    } else {
      try {
        emailScript = generateEmailScript({
          record,
          username,
          displayName: displayName || "",
          department: department || "",
          password,
        });
      } catch (err: unknown) {
        emailScriptError = err instanceof Error ? err.message : String(err);
      }

      if (exchangeHybridRequested) {
        try {
          exchangeHybridScript = generateExchangeHybridScript(username);
        } catch (err: unknown) {
          exchangeHybridScriptError =
            err instanceof Error ? err.message : String(err);
        }
      }
    }
  }

  const activeScriptError =
    activeScriptTab === "ad"
      ? standardScriptError
      : activeScriptTab === "email"
        ? emailScriptError
        : exchangeHybridScriptError;
  const activeScriptText =
    activeScriptTab === "ad"
      ? standardScript
      : activeScriptTab === "email"
        ? emailScript
        : exchangeHybridScript;
  const canCopyActiveScript = Boolean(!activeScriptError && activeScriptText);

  const handleRegeneratePassword = () => {
    const newPass = generateRandomPassword(8);
    setPassword(newPass);
  };

  const hospitalsList =
    record.hospitals && record.hospitals.length > 0
      ? record.hospitals
          .map((h) => h.name_th || h.code)
          .filter((v) => !isMissingOrNoData(v))
      : record["โรงพยาบาล"]
        ? record["โรงพยาบาล"]
            .split(",")
            .map((h) => h.trim())
            .filter((v) => !isMissingOrNoData(v))
        : [];

  const displayOrNoData = (value: string | undefined | null): string =>
    isMissingOrNoData(value) ? "ไม่มีข้อมูล" : value!.trim();

  let emailDomain = "";
  try {
    emailDomain = resolveBranchMetadataForRecord(record).emailDomain;
  } catch {
    emailDomain = "";
  }
  const trimmedUsername = username.trim();
  const emailAddress =
    trimmedUsername && emailDomain ? `${trimmedUsername}@${emailDomain}` : "";

  const rawCitizenId = (
    record["เลขที่บัตรประชาชน"] ||
    (record as unknown as { citizen_id?: string }).citizen_id ||
    ""
  ).trim();
  const citizenIdLast4 = (record.citizen_id_last4 || "").trim();
  const citizenIdDisplay = !isMissingOrNoData(rawCitizenId)
    ? rawCitizenId
    : !isMissingOrNoData(citizenIdLast4)
      ? `•••••••••${citizenIdLast4}`
      : "";

  const grantedScopes = ENTITLEMENT_SCOPES.filter((scope) => {
    const val = record[scope.recordKey];
    return typeof val === "string" && val.trim().toUpperCase() === "Y";
  });

  const departmentRole = [record["แผนก"], record["ฝ่าย"], record["ตำแหน่ง"]]
    .filter((v) => !isMissingOrNoData(v))
    .map((v) => v!.trim())
    .join(" / ");

  const empId = (record["รหัสพนักงานผู้ขอ"] || "").trim();
  const hasEmpId = !isMissingOrNoData(empId);

  return (
    <div className="w-full space-y-6">
      {statusError && (
        <StatusToast
          tone="error"
          message={statusError}
          onClose={() => setStatusError("")}
        />
      )}
      {statusSuccess && (
        <StatusToast
          tone="success"
          message={statusSuccess}
          onClose={() => setStatusSuccess("")}
        />
      )}

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-lg font-semibold tracking-tight text-foreground">
              {record["Ref No"]}
            </h1>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset",
                isCompleted
                  ? "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:ring-emerald-400/30"
                  : "bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:ring-amber-400/30",
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  isCompleted ? "bg-emerald-500" : "bg-amber-500 animate-pulse",
                )}
                aria-hidden="true"
              />
              {isCompleted ? "เสร็จสิ้น" : "รอดำเนินการ"}
            </span>
            {record["ประเภทการขอ"] && (
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-inset ring-primary/20">
                {record["ประเภทการขอ"]}
              </span>
            )}
            {hasSubmitter && <Badge variant="secondary">ขอแทน</Badge>}
            {record.assignees && record.assignees.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span>ผู้รับผิดชอบ:</span>
                {record.assignees.map((asg) => (
                  <Badge
                    key={asg.user_id}
                    variant="outline"
                    title={asg.full_name || asg.username}
                    className="font-mono"
                  >
                    {asg.username}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            สร้างเมื่อ{" "}
            <span className="font-mono font-medium text-foreground">
              {formatThaiDateTime(record.created_at)}
            </span>
            {isCompleted &&
              (record.completed_by_username || record.completed_at) && (
                <>
                  {" "}
                  •{" "}
                  <span className="font-medium text-foreground">
                    ปิดงานโดย {record.completed_by_username || "ระบบ"}
                    {record.completed_at
                      ? ` (${formatThaiDateTime(record.completed_at)})`
                      : ""}
                  </span>
                </>
              )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isCompleted && canEdit && (
            <Button
              type="button"
              size="default"
              onClick={handleToggle}
              className="w-full sm:w-auto"
            >
              <Check data-icon="inline-start" />
              <span>ดำเนินการเสร็จสิ้น</span>
            </Button>
          )}
          {isCompleted && canEdit && user?.role === "admin" && (
            <Button
              type="button"
              variant="outline"
              size="default"
              disabled={isSubmittingStatus}
              onClick={handleToggle}
              className="w-full sm:w-auto"
            >
              <RotateCcw className="size-4" data-icon="inline-start" />
              <span>เปิดคำขอใหม่</span>
            </Button>
          )}
          {isInline && (
            <Button
              variant="ghost"
              size="icon-sm"
              nativeButton={false}
              render={
                <Link
                  href={`/requests/${record.id ?? encodeURIComponent(record["Ref No"])}`}
                  title="เปิดหน้าเต็ม"
                />
              }
            >
              <ExternalLink />
            </Button>
          )}
        </div>
      </div>

      {/* Card 1: Requester Information */}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b px-6 py-4">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <UserIcon className="size-4 text-muted-foreground" />
            <span>ข้อมูลผู้ขอ</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-5 p-6">
          {proxyParseWarning && (
            <Alert>
              <AlertTriangle />
              <AlertTitle>หมายเหตุการวิเคราะห์ผู้ยื่นคำขอแทน</AlertTitle>
              <AlertDescription>{proxyParseWarning}</AlertDescription>
            </Alert>
          )}

          {hasSubmitter && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="font-medium text-muted-foreground">
                  ผู้เขียนคำขอ (ยื่นขอแทน):
                </span>
                <span className="font-semibold text-foreground">
                  {submitterNameTh || submitterNameEn}
                </span>
                {submitterNameTh && submitterNameEn && (
                  <span className="text-muted-foreground">
                    ({submitterNameEn})
                  </span>
                )}
              </div>
              {submitterEmpId && (
                <Badge variant="outline" className="font-mono">
                  #{submitterEmpId}
                </Badge>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                ชื่อ-นามสกุลภาษาอังกฤษ
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {displayOrNoData(record["ชื่อผู้ขอ (ภาษาอังกฤษ)"])}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                ชื่อ-นามสกุลภาษาไทย
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {displayOrNoData(record["ชื่อผู้ขอ (ภาษาไทย)"])}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                รหัสพนักงาน
              </p>
              {hasEmpId ? (
                <div className="mt-1 flex items-center gap-2">
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-sm font-medium text-foreground">
                    {empId}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(empId, "emp_id")}
                    className="text-muted-foreground transition-colors hover:text-primary"
                    title="คัดลอกรหัสพนักงาน"
                  >
                    {copiedField === "emp_id" ? (
                      <Check className="size-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-sm italic text-muted-foreground">
                  ไม่ได้ระบุ
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                เลขบัตรประชาชน
              </p>
              {citizenIdDisplay ? (
                <p className="mt-1 font-mono text-sm font-medium text-foreground">
                  {citizenIdDisplay}
                </p>
              ) : (
                <p className="mt-1 text-sm italic text-muted-foreground">
                  ไม่ได้ระบุ
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                แผนกและตำแหน่ง
              </p>
              <p className="mt-1 text-sm font-medium text-foreground">
                {departmentRole || "ไม่มีข้อมูล"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                สาขาโรงพยาบาล
              </p>
              {hospitalsList.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {hospitalsList.map((hosp, idx) => (
                    <Badge key={`${hosp}-${idx}`} variant="outline">
                      {hosp}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-sm font-medium text-foreground">
                  {displayOrNoData(record["สังกัด"])}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Entitlements & Purpose */}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b px-6 py-4">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Shield className="size-4 text-muted-foreground" />
            <span>สิทธิ์ที่ขอใช้งานและหมายเหตุ</span>
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-6 p-6">
          <div>
            <p className="mb-3 text-xs font-medium text-muted-foreground">
              รายการระบบที่ขอเปิดสิทธิ์ ({grantedScopes.length} รายการ)
            </p>
            {grantedScopes.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {grantedScopes.map((scope) => {
                  const meta = ENTITLEMENT_CARD_META[scope.id];
                  const ScopeIcon = scope.Icon;
                  return (
                    <div
                      key={scope.id}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3.5",
                        meta.cardClass,
                      )}
                    >
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-lg",
                          meta.iconBoxClass,
                        )}
                      >
                        <ScopeIcon className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "text-sm font-semibold",
                            meta.titleClass,
                          )}
                        >
                          {scope.detailLabel}
                        </p>
                        <p className={cn("text-xs", meta.descClass)}>
                          {meta.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm italic text-muted-foreground">
                ไม่มีรายการสิทธิ์ที่ระบุ
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              เหตุผลความจำเป็นและหมายเหตุ
            </p>
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-foreground">
              {hasAdditionalNotes ? (
                <span className="whitespace-pre-wrap">{additionalNotes}</span>
              ) : (
                <span className="italic text-muted-foreground">
                  ไม่ได้ระบุหมายเหตุเพิ่มเติม
                </span>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Card 3: Collapsible Status History (Automate Audit Trails) */}
      <Card className="gap-0 overflow-hidden py-0">
        <button
          type="button"
          onClick={() => setIsStatusHistoryOpen((prev) => !prev)}
          aria-expanded={isStatusHistoryOpen}
          className="flex w-full items-center justify-between gap-2 px-5 py-4 text-left transition-colors hover:bg-muted/40"
        >
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              ประวัติสถานะ
            </h2>
            {!auditTrailsLoading && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {auditTrails.length}
              </span>
            )}
          </div>
          <ChevronDown
            className={cn(
              "size-4 text-muted-foreground transition-transform duration-200",
              isStatusHistoryOpen && "rotate-180",
            )}
          />
        </button>

        {isStatusHistoryOpen && (
          <CardContent className="border-t border-border p-5">
            <AuditTrailCard
              auditTrails={auditTrails}
              isLoading={auditTrailsLoading}
              embedded
            />
          </CardContent>
        )}
      </Card>

      {/* Bottom Section: Account Provisioning Credentials */}

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm font-semibold">
            ข้อมูลบัญชีสำหรับสร้างสิทธิ์
          </CardTitle>
          <CardDescription className="text-xs">
            ปรับชื่อผู้ใช้หรือสุ่มรหัสผ่านชั่วคราวก่อนคัดลอกคำสั่ง
          </CardDescription>
        </CardHeader>
        <CardContent
          className={
            adRequested && emailRequested
              ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              : adRequested || emailRequested
                ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
                : "grid grid-cols-1 gap-4"
          }
        >
          {adRequested && (
            <div className="space-y-1.5">
              <Label htmlFor="sam-account-name-input">ชื่อผู้ใช้</Label>
              <InputGroup>
                <InputGroupInput
                  id="sam-account-name-input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="ระบุชื่อผู้ใช้"
                  className="font-mono"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="xs"
                    onClick={() => copyToClipboard(username, "user")}
                    title="คัดลอกชื่อผู้ใช้"
                  >
                    {copiedField === "user" ? <Check /> : <Copy />}
                    <span>
                      {copiedField === "user" ? "คัดลอกแล้ว" : "คัดลอก"}
                    </span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          )}

          {emailRequested && (
            <div className="space-y-1.5">
              <Label htmlFor="email-address-input">อีเมล</Label>
              <InputGroup>
                <InputGroupInput
                  id="email-address-input"
                  type="text"
                  readOnly
                  value={emailAddress}
                  placeholder="ไม่มีข้อมูลอีเมล"
                  className="font-mono select-all"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="xs"
                    onClick={() => copyToClipboard(emailAddress, "email")}
                    disabled={!emailAddress}
                    title="คัดลอกอีเมล"
                  >
                    {copiedField === "email" ? <Check /> : <Copy />}
                    <span>
                      {copiedField === "email" ? "คัดลอกแล้ว" : "คัดลอก"}
                    </span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="initial-password-input">รหัสผ่านเริ่มต้น</Label>
            <InputGroup>
              <InputGroupInput
                id="initial-password-input"
                type="text"
                readOnly
                value={password}
                className="font-mono font-semibold tracking-wider select-all"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  size="xs"
                  onClick={() => copyToClipboard(password, "pass")}
                  title="คัดลอกรหัสผ่าน"
                >
                  {copiedField === "pass" ? <Check /> : <Copy />}
                  <span>
                    {copiedField === "pass" ? "คัดลอกแล้ว" : "คัดลอก"}
                  </span>
                </InputGroupButton>
                <InputGroupButton
                  size="xs"
                  onClick={handleRegeneratePassword}
                  title="สุ่มรหัสผ่านใหม่"
                >
                  <RotateCw />
                  <span>สุ่มใหม่</span>
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </div>
        </CardContent>
      </Card>

      <Tabs
        value={activeScriptTab}
        onValueChange={(val) => {
          if (val) setActiveScriptTab(val as "ad" | "email" | "exchange");
        }}
        className="w-full"
      >
        <Card className="w-full gap-0 overflow-hidden py-0">
          <CardHeader className="border-b py-4">
            <CardTitle className="flex items-center gap-2 font-mono text-sm font-semibold">
              <Terminal className="size-4 text-muted-foreground" />
              <span>ชุดคำสั่งจัดการบัญชี</span>
            </CardTitle>
            <CardDescription className="font-mono text-xs">
              {activeScriptTab === "ad"
                ? "Active Directory"
                : activeScriptTab === "email"
                  ? "Exchange / Mailbox"
                  : "Exchange Hybrid"}
            </CardDescription>
            <CardAction className="flex flex-wrap items-center gap-2">
              <TabsList>
                {adRequested && (
                  <TabsTrigger value="ad">บัญชี AD</TabsTrigger>
                )}
                {emailRequested && (
                  <>
                    <TabsTrigger value="email">Mailbox</TabsTrigger>
                    {exchangeHybridRequested && (
                      <TabsTrigger value="exchange">
                        Exchange Hybrid
                      </TabsTrigger>
                    )}
                  </>
                )}
              </TabsList>
              <Button
                size="sm"
                disabled={!canCopyActiveScript}
                title={
                  activeScriptError
                    ? "ไม่สามารถคัดลอกได้เนื่องจากสร้างคำสั่งไม่สำเร็จ"
                    : "คัดลอกคำสั่ง"
                }
                onClick={() => {
                  if (!canCopyActiveScript) return;
                  copyToClipboard(activeScriptText, activeScriptTab);
                }}
              >
                {copiedField === activeScriptTab ? (
                  <Check data-icon="inline-start" />
                ) : (
                  <Copy data-icon="inline-start" />
                )}
                <span>
                  {copiedField === activeScriptTab
                    ? "คัดลอกแล้ว"
                    : "คัดลอกคำสั่ง"}
                </span>
              </Button>
            </CardAction>
          </CardHeader>

          {activeScriptError && (
            <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
              ไม่สามารถสร้างคำสั่งได้: {activeScriptError}
            </div>
          )}

          <CardContent className="w-full bg-zinc-950 p-4 font-mono text-xs leading-6 text-zinc-100 overflow-x-auto min-h-50 max-h-95 selection:bg-primary/30">
            <TabsContent value="ad" className="mt-0 w-full">
              {standardScriptError ? null : (
                <pre className="w-full whitespace-pre">
                  {standardScript ||
                    "# No Active Directory assignment requested."}
                </pre>
              )}
            </TabsContent>
            <TabsContent value="email" className="mt-0 w-full">
              {emailScriptError ? null : (
                <pre className="w-full whitespace-pre">
                  {emailScript || "# No Exchange email assignment requested."}
                </pre>
              )}
            </TabsContent>
            <TabsContent value="exchange" className="mt-0 w-full">
              {exchangeHybridScriptError ? null : (
                <pre className="w-full whitespace-pre">
                  {exchangeHybridScript ||
                    "# No Exchange Hybrid command requested."}
                </pre>
              )}
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>

      <StatusConfirmModal
        record={record}
        isOpen={isStatusConfirmOpen}
        isLoading={isSubmittingStatus}
        onClose={() => !isSubmittingStatus && setIsStatusConfirmOpen(false)}
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
}
