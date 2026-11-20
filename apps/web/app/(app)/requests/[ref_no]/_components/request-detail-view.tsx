"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { generateRandomPassword } from "@/lib/password";
import { generateUsernameCandidates } from "@/lib/username";
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem, RequestRecord } from "@/types";
import { useAuth } from "@/context/auth-context";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Empty,
  EmptyDescription,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";
import { Skeleton } from "@repo/ui/components/skeleton";
import { StatusAlert } from "@/components/status-alert";
import { StatusBadge } from "@/components/status-badge";
import { StatusConfirmModal } from "../../_components/status-confirm-modal";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  isVpnRequest,
  shouldCreateAdAccount,
} from "@/lib/adscript";
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  Check,
  RotateCw,
  Terminal,
  Server,
  Mail,
  Globe,
  Wifi,
  Shield,
  ExternalLink,
  FileText,
  History,
} from "lucide-react";

export interface RequestDetailViewProps {
  refNoOverride?: string;
  initialRecord?: RequestRecord | null;
  onStatusUpdated?: (refNo: string, newStatus: "pending" | "completed") => void;
  isInline?: boolean;
  backHref?: string;
}

export function RequestDetailView({
  refNoOverride,
  initialRecord,
  onStatusUpdated,
  isInline = false,
  backHref = "/requests",
}: RequestDetailViewProps = {}) {
  const params = useParams();
  const rawRefNo = refNoOverride || (params?.ref_no as string | undefined);
  const ref_no = rawRefNo ? decodeURIComponent(rawRefNo) : "";

  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [recordOverride, setRecordOverride] = useState<RequestRecord | null>(
    initialRecord || null,
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [username, setUsername] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [activeScriptTab, setActiveScriptTab] = useState<
    "ad" | "email" | "exchange"
  >("ad");
  const [isStatusConfirmOpen, setIsStatusConfirmOpen] = useState(false);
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
  const targetAuditRef = record?.["Ref No"] || ref_no;

  const auditTrailsQuery = useQuery({
    queryKey: requestKeys.auditTrails(targetAuditRef),
    queryFn: ({ signal }) =>
      requestService.getAuditTrails(targetAuditRef, signal),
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
    onMutate: async (targetRefNo) => {
      await queryClient.cancelQueries({
        queryKey: requestKeys.detail(targetRefNo),
      });
      const previousDetail = queryClient.getQueryData<{
        record: RequestRecord;
        columns: string[];
      }>(requestKeys.detail(targetRefNo));
      const previousOverride = recordOverride;

      const nextStatus: "pending" | "completed" =
        record?.status === "completed" ? "pending" : "completed";
      const applyOptimistic = (prev: RequestRecord): RequestRecord => ({
        ...prev,
        status: nextStatus,
        completed_by: nextStatus === "completed" ? (user?.id ?? null) : null,
        completed_by_username:
          nextStatus === "completed" ? (user?.username ?? null) : null,
        completed_at:
          nextStatus === "completed" ? new Date().toISOString() : null,
      });

      if (previousDetail?.record) {
        queryClient.setQueryData(requestKeys.detail(targetRefNo), {
          ...previousDetail,
          record: applyOptimistic(previousDetail.record),
        });
      }
      if (initialRecord) {
        setRecordOverride((prev) =>
          prev ? applyOptimistic(prev) : applyOptimistic(initialRecord),
        );
      }

      return { previousDetail, previousOverride };
    },
    onError: (_err: Error, targetRefNo, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(
          requestKeys.detail(targetRefNo),
          context.previousDetail,
        );
      }
      if (initialRecord && context?.previousOverride !== undefined) {
        setRecordOverride(context.previousOverride);
      }
    },
    onSuccess: (res, targetRefNo) => {
      const nextStatus = res.status as "pending" | "completed";
      if (onStatusUpdated) {
        onStatusUpdated(targetRefNo, nextStatus);
      }
    },
    onSettled: (_data, _error, targetRefNo) => {
      queryClient.invalidateQueries({
        queryKey: requestKeys.detail(targetRefNo),
      });
      queryClient.invalidateQueries({
        queryKey: requestKeys.auditTrails(targetRefNo),
      });
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
    },
  });

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading provisioning profile"
        className="space-y-3.5 w-full"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-32" />
        </div>

        {/* Profile & Identity Skeleton */}
        <div className="bg-card rounded-md border border-border p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
            </div>
            <Skeleton className="h-7 w-28" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </div>
        </div>

        {/* Username & Password Skeleton */}
        <div className="bg-card rounded-md border border-border p-4 space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-7 w-36" />
          </div>
          <Skeleton className="h-8 w-full max-w-md" />
        </div>

        {/* Terminal Script Panel Skeleton */}
        <div className="bg-terminal rounded-md border border-terminal-border overflow-hidden">
          <div className="px-3.5 py-2.5 bg-terminal-surface border-b border-terminal-border flex items-center justify-between">
            <div className="h-4 w-36 rounded bg-terminal-surface motion-safe:animate-pulse" />
            <div className="h-6 w-24 rounded bg-terminal-surface motion-safe:animate-pulse" />
          </div>
          <div className="p-4 space-y-2.5 min-h-[180px]">
            <div className="h-3.5 w-2/3 rounded bg-terminal-muted motion-safe:animate-pulse" />
            <div className="h-3.5 w-1/2 rounded bg-terminal-muted motion-safe:animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-terminal-muted motion-safe:animate-pulse" />
            <div className="h-3.5 w-3/4 rounded bg-terminal-muted motion-safe:animate-pulse" />
            <div className="h-3.5 w-2/5 rounded bg-terminal-muted motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <Card className="py-0 shadow-xs">
        <CardContent className="p-8">
          <Empty className="border-0 p-0">
            <EmptyMedia className="bg-destructive-surface text-destructive">
              <AlertTriangle className="w-4 h-4" />
            </EmptyMedia>
            <EmptyTitle className="text-sm">Request record not found</EmptyTitle>
            <EmptyDescription className="font-mono text-xs">
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : `Ref No: ${ref_no}`}
            </EmptyDescription>
            {!isInline && (
              <Link href="/requests" className="mt-2 inline-block">
                <Button variant="default" size="sm">
                  Back to queue
                </Button>
              </Link>
            )}
          </Empty>
        </CardContent>
      </Card>
    );
  }

  const isCompleted = record.status === "completed";

  const handleToggle = () => {
    if (!record["Ref No"]) return;
    setIsStatusConfirmOpen(true);
  };

  const handleConfirmToggle = (targetRefNo: string) => {
    toggleStatusMutation.mutate(targetRefNo, {
      onSettled: () => {
        setIsStatusConfirmOpen(false);
      },
    });
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const department = record["แผนก"] || record["ฝ่าย"];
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
    additionalNotes &&
      additionalNotes !== "-" &&
      additionalNotes !== "No Data",
  );

  let standardScript = "";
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
        const msg = err instanceof Error ? err.message : String(err);
        standardScript = `# Unable to generate AD script: ${msg}`;
      }
    }
  }

  let emailScript = "";
  let exchangeHybridScript = "";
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
        const msg = err instanceof Error ? err.message : String(err);
        emailScript = `# Unable to generate Email script: ${msg}`;
      }

      if (exchangeHybridRequested) {
        try {
          exchangeHybridScript = generateExchangeHybridScript(username);
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          exchangeHybridScript = `# Unable to generate Exchange Hybrid command: ${msg}`;
        }
      }
    }
  }

  const handleRegeneratePassword = () => {
    const newPass = generateRandomPassword(8);
    setPassword(newPass);
  };

  const hospitalsList =
    record.hospitals && record.hospitals.length > 0
      ? record.hospitals.map((h) => h.name_th || h.code).filter(Boolean)
      : record["โรงพยาบาล"]
        ? record["โรงพยาบาล"]
          .split(",")
          .map((h) => h.trim())
          .filter(Boolean)
        : [];

  const rawCitizenId = (record["เลขที่บัตรประชาชน"] || "").trim();
  const fullCitizenId =
    rawCitizenId && rawCitizenId !== "-" && rawCitizenId !== "No Data"
      ? rawCitizenId
      : "-";

  const services = [
    {
      label: "Active Directory Account",
      badge: "AD Domain",
      key: "Domain Phyathai (AD)",
      color: "blue",
      icon: Server,
    },
    {
      label: "Exchange Mailbox",
      badge: "Mailbox",
      key: "E-mail (มีค่าใช้จ่าย)",
      color: "violet",
      icon: Mail,
    },
    {
      label: "Internet Access",
      badge: "Internet",
      key: "Internet",
      color: "neutral",
      icon: Wifi,
    },
    {
      label: "External Web App",
      badge: "Web App",
      key: "External Web App",
      color: "neutral",
      icon: Globe,
    },
    {
      label: "Radiology VPN",
      badge: "VPN",
      key: "VPN (เฉพาะรังสีแพทย์)",
      color: "neutral",
      icon: Shield,
    },
  ];

  return (
    <div className="space-y-3.5 w-full">
      {toggleStatusMutation.error && (
        <StatusAlert
          tone="error"
          message={
            toggleStatusMutation.error instanceof Error
              ? toggleStatusMutation.error.message
              : "Failed to update request status"
          }
          onClose={() => toggleStatusMutation.reset()}
        />
      )}
      {/* Top Breadcrumb & Status Bar */}
      {!isInline && (
        <div className="flex items-center justify-between gap-3 text-xs">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-primary transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to requests queue</span>
          </Link>
          <span className="font-mono text-[11px] text-muted-foreground">
            Ref No: {record["Ref No"]}
          </span>
        </div>
      )}

      {/* Profile & Status Header */}
      <div className="bg-card rounded-md border border-border p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-bold text-foreground">
                {record["Ref No"]}
              </span>
              <StatusBadge tone={isCompleted ? "done" : "pending"} dot>
                {isCompleted ? "Provisioned" : "Pending action"}
              </StatusBadge>
              {record["ประเภทการขอ"] && (
                <StatusBadge tone="neutral">{record["ประเภทการขอ"]}</StatusBadge>
              )}
              {hasSubmitter && (
                <StatusBadge tone="ad" dot>
                  ขอแทน (On behalf)
                </StatusBadge>
              )}
              {record.assignees && record.assignees.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>Assigned to:</span>
                  {record.assignees.map((asg) => (
                    <StatusBadge
                      key={asg.user_id}
                      tone="neutral"
                      title={asg.full_name || asg.username}
                      className="font-mono text-[10px]"
                    >
                      {asg.username}
                    </StatusBadge>
                  ))}
                </span>
              )}
            </div>
            {isCompleted &&
              (record.completed_by_username || record.completed_at) && (
                <p className="font-mono text-[11px] text-done">
                  Closed by {record.completed_by_username || "system"}
                  {record.completed_at
                    ? ` at ${formatThaiDateTime(record.completed_at)}`
                    : ""}
                </p>
              )}
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <div className="flex items-center gap-2 bg-background px-2.5 py-1 rounded border border-border">
                <span className="text-xs text-muted-foreground">
                  Status:
                </span>
                <div className="inline-flex items-center gap-2">
                  <Switch
                    checked={isCompleted}
                    onCheckedChange={() => handleToggle()}
                    size="sm"
                    aria-label="Provisioning status"
                  />
                  <span className="text-xs font-medium text-foreground select-none">
                    {isCompleted ? "Done" : "Pending"}
                  </span>
                </div>
              </div>
            )}
            {isInline && (
              <Link
                href={`/requests/${encodeURIComponent(record["Ref No"])}`}
                className="p-1 rounded text-muted-foreground hover:text-primary transition"
                title="Open full page"
              >
                <ExternalLink className="w-4 h-4" />
              </Link>
            )}
          </div>
        </div>

        {/* Proxy parse warning */}
        {proxyParseWarning && (
          <div
            role="status"
            className="mt-3 px-3 py-2 rounded border border-border bg-pending-surface/60 text-xs text-foreground flex items-start gap-2"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-pending shrink-0 mt-0.5" />
            <span>{proxyParseWarning}</span>
          </div>
        )}

        {/* Submitter Block (when submitted on behalf — placed above Requester) */}
        {hasSubmitter && (
          <div className="mt-3 px-3 py-2.5 rounded-md border border-border bg-background flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[11px] font-medium text-primary">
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
              <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-card border border-border text-foreground">
                #{submitterEmpId}
              </span>
            )}
          </div>
        )}

        {/* Identity Details */}
        {hasSubmitter && (
          <div className="pt-3 text-[11px] font-medium text-muted-foreground">
            เจ้าของบัญชีที่จะสร้าง (Account holder)
          </div>
        )}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-xs ${hasSubmitter ? "pt-1.5" : "pt-3"
            }`}
        >
          <div>
            <span className="text-[10px] text-muted-foreground block">
              Requester (EN)
            </span>
            <span className="font-medium text-foreground">
              {record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Requester (TH)
            </span>
            <span className="font-medium text-foreground">
              {record["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Employee ID
            </span>
            <span className="font-mono font-medium text-foreground">
              {record["รหัสพนักงานผู้ขอ"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Citizen ID
            </span>
            <span className="font-mono font-medium text-foreground">
              {fullCitizenId}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Department / Role
            </span>
            <span className="text-foreground">
              {record["แผนก"] || record["ฝ่าย"] || record["ตำแหน่ง"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block mb-0.5">
              Hospital branches
            </span>
            {hospitalsList.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {hospitalsList.map((hosp, idx) => (
                  <span
                    key={`${hosp}-${idx}`}
                    className="px-1.5 py-0.5 rounded bg-muted border border-border text-[11px] font-medium text-foreground"
                  >
                    {hosp}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-foreground">
                {record["สังกัด"] || "-"}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Created timestamp
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {formatThaiDateTime(record.created_at)}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-muted-foreground block">
              Closed / Audit trail
            </span>
            {isCompleted ? (
              <div className="font-mono text-[11px] text-done">
                <span>{record.completed_by_username || "Completed"}</span>
                {record.completed_at && (
                  <span className="block text-[10px] text-muted-foreground">
                    {formatThaiDateTime(record.completed_at)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-pending">
                Pending completion
              </span>
            )}
          </div>
        </div>

        {/* Entitlements requested strip */}
        <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground mr-1">
            Entitlements:
          </span>
          {services.map((svc, i) => {
            const val = record[svc.key as keyof RequestRecord] as string;
            const isGranted = val && val.trim().toUpperCase() === "Y";
            if (!isGranted) return null;

            return (
              <StatusBadge
                key={i}
                tone={
                  svc.color === "blue"
                    ? "ad"
                    : svc.color === "violet"
                      ? "mailbox"
                      : "neutral"
                }
                icon={<svc.icon className="w-3 h-3" />}
                className="font-mono text-[11px]"
              >
                {svc.badge}
              </StatusBadge>
            );
          })}
        </div>

        {/* Additional Notes (if present) */}
        {hasAdditionalNotes && (
          <div className="mt-3 pt-3 border-t border-border">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground mb-1">
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>Notes / Remarks</span>
            </div>
            <div className="p-2.5 rounded bg-background border border-border text-xs text-foreground whitespace-pre-wrap leading-relaxed">
              {additionalNotes}
            </div>
          </div>
        )}

        {/* Status Transition History */}
        {record.status_history && record.status_history.length > 0 && (
          <div className="mt-3 pt-3 border-t border-border">
            <span className="text-[11px] font-medium text-muted-foreground block mb-2">
              Status history
            </span>
            <ol className="space-y-2.5">
              {record.status_history.map((item, idx) => {
                const isToCompleted = item.to_status === "completed";
                return (
                  <li
                    key={`${item.changed_at}-${idx}`}
                    className="relative pl-4 border-l border-border pb-1 last:pb-0"
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[4.5px] top-1.5 w-2 h-2 rounded-full ${
                        isToCompleted ? "bg-done" : "bg-pending"
                      }`}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge tone="neutral" className="font-mono text-[10px]">
                          {item.from_status || "new"}
                        </StatusBadge>
                        <span className="text-muted-foreground text-[11px]">→</span>
                        <StatusBadge
                          tone={isToCompleted ? "done" : "pending"}
                          className="font-mono text-[10px]"
                        >
                          {item.to_status}
                        </StatusBadge>
                        {item.changed_by_username && (
                          <span className="text-[11px] text-muted-foreground">
                            by{" "}
                            <span className="font-medium text-foreground">
                              {item.changed_by_username}
                            </span>
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {formatThaiDateTime(item.changed_at, {
                          includeSeconds: true,
                        })}
                      </span>
                    </div>
                    {item.note && (
                      <p className="mt-1 text-xs text-muted-foreground bg-background border border-border rounded px-2.5 py-1 max-w-prose">
                        {item.note}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {/* SAMAccountName & Password Generator */}
      <Card className="py-0 shadow-xs">
        <CardContent className="p-4 space-y-3">
          {/* Default SAMAccountName with editable input */}
          <div>
            <Label
              htmlFor="sam-account-name-input"
              className="block text-xs font-semibold text-foreground mb-1.5"
            >
              AD SAMAccountName
            </Label>

            <div className="flex items-center gap-2">
              <Input
                id="sam-account-name-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username..."
                className="w-full max-w-xs h-8 text-xs font-mono bg-card dark:bg-background"
              />
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => copyToClipboard(username, "user")}
                className="shrink-0"
                title="Copy username"
              >
                {copiedField === "user" ? (
                  <Check className="w-3 h-3 text-done" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedField === "user" ? "Copied" : "Copy"}</span>
              </Button>
            </div>
          </div>

          {/* Temporary Password */}
          <div className="pt-2 border-t border-border">
            <Label className="block text-xs font-semibold text-foreground mb-1.5">
              Initial Provisioning Password
            </Label>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs px-3 py-1 rounded bg-background border border-border text-pending font-bold tracking-wider select-all">
                {password}
              </span>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => copyToClipboard(password, "pass")}
                title="Copy password"
              >
                {copiedField === "pass" ? (
                  <Check className="w-3 h-3 text-done" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedField === "pass" ? "Copied" : "Copy"}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleRegeneratePassword}
                className="text-primary hover:text-primary"
                title="Regenerate password"
              >
                <RotateCw className="w-3 h-3" />
                <span>Regenerate</span>
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Script Panel — The Memorable Element */}
      <Tabs
        value={activeScriptTab}
        onValueChange={(val) => {
          if (val) setActiveScriptTab(val as "ad" | "email" | "exchange");
        }}
        className="bg-terminal rounded-md border border-terminal-border overflow-hidden shadow-sm flex flex-col"
      >
        {/* Terminal Header & Mode Bar */}
        <div className="px-3.5 py-2.5 bg-terminal-surface border-b border-terminal-border flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-done" />
            <span className="text-xs font-mono font-semibold text-terminal-foreground">
              PowerShell Script Desk
            </span>
          </div>

          {/* Script Mode Tabs */}
          <TabsList className="bg-terminal p-0.5 rounded border border-terminal-border text-xs gap-1">
            {adRequested && (
              <TabsTrigger
                value="ad"
                className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-active:bg-primary data-active:text-primary-foreground data-active:border-transparent data-active:font-semibold dark:data-active:bg-primary dark:data-active:text-primary-foreground"
              >
                AD account
              </TabsTrigger>
            )}
            {emailRequested && (
              <>
                <TabsTrigger
                  value="email"
                  className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-active:bg-mail-violet data-active:text-white data-active:border-transparent data-active:font-semibold dark:data-active:bg-mail-violet dark:data-active:text-white"
                >
                  Mailbox
                </TabsTrigger>
                {exchangeHybridRequested && (
                  <TabsTrigger
                    value="exchange"
                    className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-active:bg-mail-violet data-active:text-white data-active:border-transparent data-active:font-semibold dark:data-active:bg-mail-violet dark:data-active:text-white"
                  >
                    Exchange Hybrid
                  </TabsTrigger>
                )}
              </>
            )}
          </TabsList>

          {/* Primary Copy Script Button */}
          <Button
            variant="default"
            size="xs"
            onClick={() => {
              const targetScript =
                activeScriptTab === "ad"
                  ? standardScript
                  : activeScriptTab === "email"
                    ? emailScript
                    : exchangeHybridScript;
              copyToClipboard(targetScript, activeScriptTab);
            }}
            className="text-[11px] gap-1 font-mono"
          >
            {copiedField === activeScriptTab ? (
              <Check className="w-3 h-3 text-white" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>
              {copiedField === activeScriptTab ? "Copied" : "Copy script"}
            </span>
          </Button>
        </div>

        {/* Terminal Context Strip */}
        <div className="px-4 py-1.5 bg-terminal-muted border-b border-terminal-border flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-terminal-muted-foreground">
          <div className="flex items-center gap-2">
            <span
              className={`w-1.5 h-1.5 rounded-full ${activeScriptTab === "ad" ? "bg-ad-blue" : "bg-mail-violet"
                }`}
            />
            <span>
              {activeScriptTab === "ad"
                ? "Active Directory"
                : activeScriptTab === "email"
                  ? "Exchange / Mailbox"
                  : "Exchange Hybrid"}
            </span>
          </div>
          <span>Target: {username || "not selected"}</span>
        </div>

        {/* Terminal Code Viewer */}
        <div className="p-4 bg-terminal overflow-x-auto min-h-[200px] max-h-[380px] font-mono text-xs text-terminal-foreground leading-6 selection:bg-primary/30">
          <TabsContent value="ad" className="mt-0">
            <pre className="whitespace-pre">
              {standardScript || "# No Active Directory assignment requested."}
            </pre>
          </TabsContent>
          <TabsContent value="email" className="mt-0">
            <pre className="whitespace-pre">
              {emailScript || "# No Exchange email assignment requested."}
            </pre>
          </TabsContent>
          <TabsContent value="exchange" className="mt-0">
            <pre className="whitespace-pre">
              {exchangeHybridScript ||
                "# No Exchange Hybrid command requested."}
            </pre>
          </TabsContent>
        </div>
      </Tabs>

      {/* Automate Audit Trails */}
      <div className="bg-card rounded-md border border-border p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-semibold text-foreground">
              Automate Audit Trails
            </h3>
          </div>
          <span className="font-mono text-[11px] text-muted-foreground">
            {auditTrails.length}{" "}
            {auditTrails.length === 1 ? "entry" : "entries"}
          </span>
        </div>

        {auditTrailsLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading audit trails"
            className="mt-3 space-y-3"
          >
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="pl-4 border-l border-border space-y-1.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-3.5 w-44" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-3 w-36" />
              </div>
            ))}
          </div>
        ) : auditTrails.length === 0 ? (
          <p className="py-4 text-xs text-muted-foreground">
            No audit trails synced from Automate for this request.
          </p>
        ) : (
          <ol className="mt-3 space-y-2.5">
            {auditTrails.map((trail, idx) => {
              const statusText = `${trail.status || ""} ${trail.action || ""}`;
              const isApproved = /อนุมัติ|completed|done|save/i.test(
                statusText,
              );
              const isRejected = /ไม่อนุมัติ|reject|cancel|ยกเลิก/i.test(
                statusText,
              );
              const dotColor = isRejected
                ? "bg-destructive"
                : isApproved
                  ? "bg-done"
                  : "bg-pending";

              return (
                <li
                  key={trail.id ?? `${trail.seq}-${idx}`}
                  className="relative pl-4 border-l border-border pb-1 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[4.5px] top-1.5 w-2 h-2 rounded-full ${dotColor}`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {trail.action || trail.status || "Updated"}
                      </span>
                      {trail.status && trail.status !== trail.action && (
                        <span className="text-[11px] text-muted-foreground">
                          {trail.status}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {trail.action_at || "-"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    <span>By: </span>
                    <span className="font-medium text-foreground">
                      {trail.action_by || "-"}
                    </span>
                  </div>
                  {trail.comment && trail.comment !== "-" && (
                    <p className="mt-1 text-xs text-foreground bg-background border border-border rounded px-2.5 py-1.5 max-w-[75ch] leading-relaxed">
                      {trail.comment}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <StatusConfirmModal
        record={record}
        isOpen={isStatusConfirmOpen}
        isLoading={toggleStatusMutation.isPending}
        onClose={() =>
          !toggleStatusMutation.isPending && setIsStatusConfirmOpen(false)
        }
        onConfirm={handleConfirmToggle}
      />
    </div>
  );
}
