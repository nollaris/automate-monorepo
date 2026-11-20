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
import { Badge } from "@repo/ui/components/badge";
import { Switch } from "@repo/ui/components/switch";
import { Skeleton } from "@repo/ui/components/skeleton";
import { notify as toast } from "@/lib/notify";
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
    if (detailQuery.isError && detailQuery.error) {
      toast.error(
        detailQuery.error instanceof Error
          ? detailQuery.error.message
          : "Request record not found.",
      );
    }
  }, [detailQuery.isError, detailQuery.error]);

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
    onError: (err: Error, targetRefNo, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData(
          requestKeys.detail(targetRefNo),
          context.previousDetail,
        );
      }
      if (initialRecord && context?.previousOverride !== undefined) {
        setRecordOverride(context.previousOverride);
      }
      toast.error(err.message || "Failed to update status");
    },
    onSuccess: (res, targetRefNo) => {
      const nextStatus = res.status as "pending" | "completed";
      toast.success(res.message || `Status updated to ${nextStatus}`);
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
        <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e2dc] dark:border-[#283244]">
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
        <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-7 w-32" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-7 w-36" />
          </div>
          <Skeleton className="h-8 w-full max-w-md" />
        </div>

        {/* Terminal Script Panel Skeleton */}
        <div className="bg-[#11151c] rounded-md border border-[#283244] overflow-hidden">
          <div className="px-3.5 py-2.5 bg-[#181e28] border-b border-[#283244] flex items-center justify-between">
            <div className="h-4 w-36 rounded bg-[#222a3a] motion-safe:animate-pulse" />
            <div className="h-6 w-24 rounded bg-[#222a3a] motion-safe:animate-pulse" />
          </div>
          <div className="p-4 space-y-2.5 min-h-[180px]">
            <div className="h-3.5 w-2/3 rounded bg-[#1b2230] motion-safe:animate-pulse" />
            <div className="h-3.5 w-1/2 rounded bg-[#1b2230] motion-safe:animate-pulse" />
            <div className="h-3.5 w-5/6 rounded bg-[#1b2230] motion-safe:animate-pulse" />
            <div className="h-3.5 w-3/4 rounded bg-[#1b2230] motion-safe:animate-pulse" />
            <div className="h-3.5 w-2/5 rounded bg-[#1b2230] motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-8 text-center">
        <div className="w-8 h-8 rounded-md bg-[#fef2f2] dark:bg-[#2e1313] text-[#dc2626] flex items-center justify-center mx-auto mb-2">
          <AlertTriangle className="w-4 h-4" />
        </div>
        <h2 className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
          Request record not found
        </h2>
        <p className="text-xs text-[#667085] mt-1 font-mono">
          Ref No: {ref_no}
        </p>
        {!isInline && (
          <Link href="/requests" className="mt-4 inline-block">
            <Button variant="primary" size="sm">
              Back to queue
            </Button>
          </Link>
        )}
      </div>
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
    const labelMap: Record<string, string> = {
      user: "Username copied to clipboard.",
      pass: "Temporary password copied to clipboard.",
      ad: "AD script copied to clipboard.",
      email: "Mailbox script copied to clipboard.",
      exchange: "Exchange Hybrid script copied to clipboard.",
    };
    toast.success(labelMap[field] || "Copied to clipboard.");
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
    toast.success("Generated compliant temporary password.");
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
      {/* Top Breadcrumb & Status Bar */}
      {!isInline && (
        <div className="flex items-center justify-between gap-3 text-xs">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 font-medium text-[#667085] hover:text-[#2f5bea] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to requests queue</span>
          </Link>
          <span className="font-mono text-[11px] text-[#667085]">
            Ref No: {record["Ref No"]}
          </span>
        </div>
      )}

      {/* Profile & Status Header */}
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#e2e2dc] dark:border-[#283244]">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-base font-bold text-[#1d2330] dark:text-[#f3f4f6]">
                {record["Ref No"]}
              </span>
              <Badge variant={isCompleted ? "success" : "warning"} dot>
                {isCompleted ? "Provisioned" : "Pending action"}
              </Badge>
              {record["ประเภทการขอ"] && (
                <Badge variant="neutral">{record["ประเภทการขอ"]}</Badge>
              )}
              {hasSubmitter && (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border border-[#2f5bea]/30 bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2f5bea] shrink-0" />
                  ขอแทน (On behalf)
                </span>
              )}
              {record.assignees && record.assignees.length > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>Assigned to:</span>
                  {record.assignees.map((asg) => (
                    <Badge
                      key={asg.user_id}
                      variant="neutral"
                      title={asg.full_name || asg.username}
                      className="font-mono text-[10px]"
                    >
                      {asg.username}
                    </Badge>
                  ))}
                </span>
              )}
            </div>
            {isCompleted &&
              (record.completed_by_username || record.completed_at) && (
                <p className="font-mono text-[11px] text-[#1f8f5f] dark:text-[#38c187]">
                  Closed by {record.completed_by_username || "system"}
                  {record.completed_at
                    ? ` at ${formatThaiDateTime(record.completed_at)}`
                    : ""}
                </p>
              )}
          </div>

          <div className="flex items-center gap-2">
            {canEdit && (
              <div className="flex items-center gap-2 bg-[#f6f6f3] dark:bg-[#11151c] px-2.5 py-1 rounded border border-[#e2e2dc] dark:border-[#283244]">
                <span className="text-xs text-[#667085] dark:text-[#94a3b8]">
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
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Requester (EN)
            </span>
            <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6]">
              {record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Requester (TH)
            </span>
            <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6]">
              {record["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Employee ID
            </span>
            <span className="font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6]">
              {record["รหัสพนักงานผู้ขอ"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Citizen ID
            </span>
            <span className="font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6]">
              {fullCitizenId}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Department / Role
            </span>
            <span className="text-[#1d2330] dark:text-[#f3f4f6]">
              {record["แผนก"] || record["ฝ่าย"] || record["ตำแหน่ง"] || "-"}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block mb-0.5">
              Hospital branches
            </span>
            {hospitalsList.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {hospitalsList.map((hosp, idx) => (
                  <span
                    key={`${hosp}-${idx}`}
                    className="px-1.5 py-0.5 rounded bg-[#eeeee9] dark:bg-[#202735] border border-[#e2e2dc] dark:border-[#283244] text-[11px] font-medium text-[#1d2330] dark:text-[#f3f4f6]"
                  >
                    {hosp}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-[#1d2330] dark:text-[#f3f4f6]">
                {record["สังกัด"] || "-"}
              </span>
            )}
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Created timestamp
            </span>
            <span className="font-mono text-[11px] text-[#667085] dark:text-[#94a3b8]">
              {formatThaiDateTime(record.created_at)}
            </span>
          </div>

          <div>
            <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] block">
              Closed / Audit trail
            </span>
            {isCompleted ? (
              <div className="font-mono text-[11px] text-[#1f8f5f] dark:text-[#38c187]">
                <span>{record.completed_by_username || "Completed"}</span>
                {record.completed_at && (
                  <span className="block text-[10px] text-[#667085] dark:text-[#94a3b8]">
                    {formatThaiDateTime(record.completed_at)}
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-[#d98a00]">
                Pending completion
              </span>
            )}
          </div>
        </div>

        {/* Entitlements requested strip */}
        <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#667085] dark:text-[#94a3b8] mr-1">
            Entitlements:
          </span>
          {services.map((svc, i) => {
            const val = record[svc.key as keyof RequestRecord] as string;
            const isGranted = val && val.trim().toUpperCase() === "Y";
            if (!isGranted) return null;

            return (
              <span
                key={i}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium border ${svc.color === "blue"
                    ? "bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff] border-[#2f5bea]/30"
                    : svc.color === "violet"
                      ? "bg-[#f5f0fc] dark:bg-[#261f3d] text-[#7a4fd6] dark:text-[#aa8bf5] border-[#7a4fd6]/30"
                      : "bg-[#eeeee9] dark:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] border-[#e2e2dc] dark:border-[#283244]"
                  }`}
              >
                <svc.icon className="w-3 h-3" />
                <span>{svc.badge}</span>
              </span>
            );
          })}
        </div>

        {/* Additional Notes (if present) */}
        {hasAdditionalNotes && (
          <div className="mt-3 pt-3 border-t border-[#e2e2dc] dark:border-[#283244]">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#667085] dark:text-[#94a3b8] mb-1">
              <FileText className="w-3.5 h-3.5 text-[#2f5bea]" />
              <span>Notes / Remarks</span>
            </div>
            <div className="p-2.5 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] text-xs text-[#1d2330] dark:text-[#f3f4f6] whitespace-pre-wrap leading-relaxed">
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
                        <Badge variant="neutral" className="font-mono text-[10px]">
                          {item.from_status || "new"}
                        </Badge>
                        <span className="text-muted-foreground text-[11px]">→</span>
                        <Badge
                          variant={isToCompleted ? "success" : "warning"}
                          className="font-mono text-[10px]"
                        >
                          {item.to_status}
                        </Badge>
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
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 shadow-xs space-y-3">
        {/* Default SAMAccountName with editable input */}
        <div>
          <label className="block text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6] mb-1.5">
            AD SAMAccountName
          </label>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username..."
              className="w-full max-w-xs px-3 py-1 text-xs font-mono rounded border border-[#e2e2dc] dark:border-[#283244] bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] focus:outline-none focus:ring-1 focus:ring-[#2f5bea]"
            />
            <button
              type="button"
              onClick={() => copyToClipboard(username, "user")}
              className="px-2 py-1 rounded text-xs border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] flex items-center gap-1 transition cursor-pointer shrink-0"
              title="Copy username"
            >
              {copiedField === "user" ? (
                <Check className="w-3 h-3 text-[#1f8f5f]" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedField === "user" ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        {/* Temporary Password */}
        <div className="pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
          <label className="block text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6] mb-1.5">
            Initial Provisioning Password
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs px-3 py-1 rounded bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] text-[#d98a00] font-bold tracking-wider select-all">
              {password}
            </span>
            <button
              type="button"
              onClick={() => copyToClipboard(password, "pass")}
              className="px-2 py-1 rounded text-xs border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] dark:hover:bg-[#202735] text-[#1d2330] dark:text-[#f3f4f6] flex items-center gap-1 transition cursor-pointer"
              title="Copy password"
            >
              {copiedField === "pass" ? (
                <Check className="w-3 h-3 text-[#1f8f5f]" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedField === "pass" ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={handleRegeneratePassword}
              className="px-2 py-1 rounded text-xs border border-[#e2e2dc] dark:border-[#283244] hover:bg-[#eeeee9] dark:hover:bg-[#202735] text-[#2f5bea] dark:text-[#7ba1ff] flex items-center gap-1 transition cursor-pointer"
              title="Regenerate password"
            >
              <RotateCw className="w-3 h-3" />
              <span>Regenerate</span>
            </button>
          </div>
        </div>
      </div>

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
                className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-[selected]:bg-primary data-[selected]:text-primary-foreground data-[selected]:font-semibold"
              >
                AD account
              </TabsTrigger>
            )}
            {emailRequested && (
              <>
                <TabsTrigger
                  value="email"
                  className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-[selected]:bg-mail-violet data-[selected]:text-white data-[selected]:font-semibold"
                >
                  Mailbox
                </TabsTrigger>
                {exchangeHybridRequested && (
                  <TabsTrigger
                    value="exchange"
                    className="px-2.5 py-0.5 rounded font-mono text-[11px] text-terminal-muted-foreground hover:text-terminal-foreground data-[selected]:bg-mail-violet data-[selected]:text-white data-[selected]:font-semibold"
                  >
                    Exchange Hybrid
                  </TabsTrigger>
                )}
              </>
            )}
          </TabsList>

          {/* Primary Copy Script Button */}
          <Button
            variant="primary"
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
        <div className="px-4 py-1.5 bg-[#151a23] border-b border-[#283244] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#94a3b8]">
          <div className="flex items-center gap-2">
            <span
              className={`w-1.5 h-1.5 rounded-full ${activeScriptTab === "ad" ? "bg-[#2f5bea]" : "bg-[#7a4fd6]"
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
        <div className="p-4 bg-[#11151c] overflow-x-auto min-h-[200px] max-h-[380px] font-mono text-xs text-[#e5e7eb] leading-6 selection:bg-[#2f5bea]/30">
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
      <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#e2e2dc] dark:border-[#283244]">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#2f5bea]" />
            <h3 className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
              Automate Audit Trails
            </h3>
          </div>
          <span className="font-mono text-[11px] text-[#667085] dark:text-[#94a3b8]">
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
                className="pl-4 border-l border-[#e2e2dc] dark:border-[#283244] space-y-1.5"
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
          <p className="py-4 text-xs text-[#667085] dark:text-[#94a3b8]">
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
                ? "bg-[#dc2626]"
                : isApproved
                  ? "bg-[#1f8f5f]"
                  : "bg-[#d98a00]";

              return (
                <li
                  key={trail.id ?? `${trail.seq}-${idx}`}
                  className="relative pl-4 border-l border-[#e2e2dc] dark:border-[#283244] pb-1 last:pb-0"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[4.5px] top-1.5 w-2 h-2 rounded-full ${dotColor}`}
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                        {trail.action || trail.status || "Updated"}
                      </span>
                      {trail.status && trail.status !== trail.action && (
                        <span className="text-[11px] text-[#667085] dark:text-[#94a3b8]">
                          {trail.status}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[#667085] dark:text-[#94a3b8]">
                      {trail.action_at || "-"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#667085] dark:text-[#94a3b8]">
                    <span>By: </span>
                    <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6]">
                      {trail.action_by || "-"}
                    </span>
                  </div>
                  {trail.comment && trail.comment !== "-" && (
                    <p className="mt-1 text-xs text-[#1d2330] dark:text-[#d4d4ce] bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] rounded px-2.5 py-1.5 max-w-[75ch] leading-relaxed">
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
