"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { generateRandomPassword } from "@/lib/password";
import { generateUsernameCandidates, isMissingOrNoData } from "@/lib/username";
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem, RequestRecord } from "@/types";
import { useAuth } from "@/app/_lib/auth-context";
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
import { Separator } from "@repo/ui/components/separator";
import { Skeleton } from "@repo/ui/components/skeleton";
import { Switch } from "@repo/ui/components/switch";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { StatusToast } from "@/components/status-toast";
import { ScopeBadgesList } from "@/components/scope-badges";
import { StatusConfirmModal } from "@/components/status-confirm-modal";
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
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileText,
  RotateCw,
  Terminal,
} from "lucide-react";

export interface RequestDetailViewProps {
  refNoOverride?: string;
  initialRecord?: RequestRecord | null;
  onStatusUpdated?: (refNo: string, newStatus: "pending" | "completed") => void;
  isInline?: boolean;
  backHref?: string;
  basePath?: "/requests" | "/history";
}

export default function RequestDetailPage({
  refNoOverride,
  initialRecord,
  onStatusUpdated,
  isInline = false,
  backHref: backHrefProp,
  basePath = "/requests",
}: RequestDetailViewProps = {}) {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawReturnTo = searchParams.get("returnTo");
  const backHref =
    backHrefProp ||
    (rawReturnTo &&
    (rawReturnTo === basePath || rawReturnTo.startsWith(`${basePath}?`))
      ? rawReturnTo
      : basePath);
  const rawRefNo = refNoOverride || (params?.id as string | undefined);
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
        className="w-full space-y-4"
      >
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-5 w-32" />
        </div>

        <Card>
          <CardHeader className="border-b">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <div key={idx} className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <Skeleton className="h-4 w-44" />
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b">
            <Skeleton className="h-5 w-44" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-44 w-full" />
          </CardContent>
        </Card>
      </div>
    );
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
              <EmptyTitle>Request record not found</EmptyTitle>
              <EmptyDescription className="font-mono">
                {detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : `Ref No: ${ref_no}`}
              </EmptyDescription>
            </EmptyHeader>
            {!isInline && (
              <Button
                variant="default"
                size="sm"
                nativeButton={false}
                render={<Link href={backHref} />}
              >
                Back to queue
              </Button>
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
    isMissingOrNoData(value) ? "No data" : value!.trim();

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
      : "No data";

  return (
    <div className="w-full space-y-4">
      {toggleStatusMutation.error && (
        <StatusToast
          tone="error"
          message={
            toggleStatusMutation.error instanceof Error
              ? toggleStatusMutation.error.message
              : "Failed to update request status"
          }
          onClose={() => toggleStatusMutation.reset()}
        />
      )}

      {!isInline && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<Link href={backHref} />}
          >
            <ArrowLeft data-icon="inline-start" />
            <span>Back to requests queue</span>
          </Button>
          <Badge variant="outline" className="font-mono">
            Ref No: {record["Ref No"]}
          </Badge>
        </div>
      )}

      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="font-mono text-base font-bold">
              {record["Ref No"]}
            </CardTitle>
            <Badge variant={isCompleted ? "secondary" : "outline"}>
              {isCompleted ? "Provisioned" : "Pending action"}
            </Badge>
            {record["ประเภทการขอ"] && (
              <Badge variant="outline">{record["ประเภทการขอ"]}</Badge>
            )}
            {hasSubmitter && (
              <Badge variant="secondary">ขอแทน (On behalf)</Badge>
            )}
            {record.assignees && record.assignees.length > 0 && (
              <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <span>Assigned to:</span>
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
          {isCompleted &&
            (record.completed_by_username || record.completed_at) && (
              <CardDescription className="font-mono text-xs">
                Closed by {record.completed_by_username || "system"}
                {record.completed_at
                  ? ` at ${formatThaiDateTime(record.completed_at)}`
                  : ""}
              </CardDescription>
            )}
          <CardAction className="flex items-center gap-2">
            {canEdit && (
              <div className="flex items-center gap-2 rounded-lg border px-2.5 py-1">
                <Label
                  htmlFor="provisioning-status-switch"
                  className="text-xs text-muted-foreground"
                >
                  Status:
                </Label>
                <Switch
                  id="provisioning-status-switch"
                  checked={isCompleted}
                  onCheckedChange={() => handleToggle()}
                  disabled={isCompleted && user?.role !== "admin"}
                  title={
                    isCompleted && user?.role !== "admin"
                      ? "Only admins can re-open a request"
                      : undefined
                  }
                  size="sm"
                />
                <span className="text-xs font-medium select-none">
                  {isCompleted ? "Done" : "Pending"}
                </span>
              </div>
            )}
            {isInline && (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={
                  <Link
                    href={`/requests/${record.id ?? encodeURIComponent(record["Ref No"])}`}
                    title="Open full page"
                  />
                }
              >
                <ExternalLink />
              </Button>
            )}
          </CardAction>
        </CardHeader>

        <CardContent className="space-y-4">
          {proxyParseWarning && (
            <Alert>
              <AlertTriangle />
              <AlertTitle>Proxy parser note</AlertTitle>
              <AlertDescription>{proxyParseWarning}</AlertDescription>
            </Alert>
          )}

          {hasSubmitter && (
            <Card size="sm" className="bg-muted/40">
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="font-medium text-muted-foreground">
                    ผู้เขียนคำขอ (ยื่นขอแทน):
                  </span>
                  <span className="font-semibold">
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
              </CardContent>
            </Card>
          )}

          <div className="space-y-2">
            {hasSubmitter && (
              <p className="text-xs font-medium text-muted-foreground">
                เจ้าของบัญชีที่จะสร้าง (Account holder)
              </p>
            )}
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 md:grid-cols-4">
              <div>
                <span className="block text-xs text-muted-foreground">
                  Requester (EN)
                </span>
                <span className="font-medium">
                  {displayOrNoData(record["ชื่อผู้ขอ (ภาษาอังกฤษ)"])}
                </span>
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Requester (TH)
                </span>
                <span className="font-medium">
                  {displayOrNoData(record["ชื่อผู้ขอ (ภาษาไทย)"])}
                </span>
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Employee ID
                </span>
                <span className="font-mono font-medium">
                  {displayOrNoData(record["รหัสพนักงานผู้ขอ"])}
                </span>
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Citizen ID
                </span>
                <span className="font-mono font-medium">
                  {citizenIdDisplay}
                </span>
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Department / Role
                </span>
                <span>
                  {displayOrNoData(
                    [record["แผนก"], record["ฝ่าย"], record["ตำแหน่ง"]].find(
                      (v) => !isMissingOrNoData(v),
                    ),
                  )}
                </span>
              </div>

              <div>
                <span className="mb-1 block text-xs text-muted-foreground">
                  Hospital branches
                </span>
                {hospitalsList.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {hospitalsList.map((hosp, idx) => (
                      <Badge key={`${hosp}-${idx}`} variant="outline">
                        {hosp}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span>{displayOrNoData(record["สังกัด"])}</span>
                )}
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Created timestamp
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {formatThaiDateTime(record.created_at)}
                </span>
              </div>

              <div>
                <span className="block text-xs text-muted-foreground">
                  Closed / Audit trail
                </span>
                {isCompleted ? (
                  <div className="font-mono text-xs">
                    <span>{record.completed_by_username || "Completed"}</span>
                    {record.completed_at && (
                      <span className="block text-xs text-muted-foreground">
                        {formatThaiDateTime(record.completed_at)}
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Pending completion
                  </span>
                )}
              </div>
            </div>
          </div>

          <Separator />

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">
              Entitlements:
            </span>
            <ScopeBadgesList record={record} variant="detail" />
          </div>

          {hasAdditionalNotes && (
            <>
              <Separator />
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <FileText className="size-3.5" />
                  <span>Notes / Remarks</span>
                </div>
                <Card size="sm" className="bg-muted/30">
                  <CardContent className="whitespace-pre-wrap text-xs leading-relaxed">
                    {additionalNotes}
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {record.status_history && record.status_history.length > 0 && (
            <>
              <Separator />
              <div className="space-y-2.5">
                <span className="block text-xs font-medium text-muted-foreground">
                  Status history
                </span>
                <ol className="space-y-2.5">
                  {record.status_history.map((item, idx) => {
                    const isToCompleted = item.to_status === "completed";
                    return (
                      <li
                        key={`${item.changed_at}-${idx}`}
                        className="relative border-l pl-4 pb-1 last:pb-0"
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute top-1.5 left-0 -translate-x-1/2 size-2 rounded-full ${
                            isToCompleted ? "bg-primary" : "bg-muted-foreground"
                          }`}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="font-mono">
                              {item.from_status || "new"}
                            </Badge>
                            <span className="text-muted-foreground">→</span>
                            <Badge
                              variant={isToCompleted ? "secondary" : "outline"}
                              className="font-mono"
                            >
                              {item.to_status}
                            </Badge>
                            {item.changed_by_username && (
                              <span className="text-muted-foreground">
                                by{" "}
                                <span className="font-medium text-foreground">
                                  {item.changed_by_username}
                                </span>
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground">
                            {formatThaiDateTime(item.changed_at, {
                              includeSeconds: true,
                            })}
                          </span>
                        </div>
                        {item.note && (
                          <p className="mt-1 max-w-prose rounded-md border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground">
                            {item.note}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="text-sm font-semibold">
            Account Provisioning Credentials
          </CardTitle>
          <CardDescription>
            Adjust username or regenerate temporary password before copying
            PowerShell scripts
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
              <Label htmlFor="sam-account-name-input">Username</Label>
              <InputGroup>
                <InputGroupInput
                  id="sam-account-name-input"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username..."
                  className="font-mono"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="xs"
                    onClick={() => copyToClipboard(username, "user")}
                    title="Copy username"
                  >
                    {copiedField === "user" ? <Check /> : <Copy />}
                    <span>{copiedField === "user" ? "Copied" : "Copy"}</span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          )}

          {emailRequested && (
            <div className="space-y-1.5">
              <Label htmlFor="email-address-input">Email</Label>
              <InputGroup>
                <InputGroupInput
                  id="email-address-input"
                  type="text"
                  readOnly
                  value={emailAddress}
                  placeholder="Email unavailable"
                  className="font-mono select-all"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="xs"
                    onClick={() => copyToClipboard(emailAddress, "email")}
                    disabled={!emailAddress}
                    title="Copy email"
                  >
                    {copiedField === "email" ? <Check /> : <Copy />}
                    <span>{copiedField === "email" ? "Copied" : "Copy"}</span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="initial-password-input">
              Initial Provisioning Password
            </Label>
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
                  title="Copy password"
                >
                  {copiedField === "pass" ? <Check /> : <Copy />}
                  <span>{copiedField === "pass" ? "Copied" : "Copy"}</span>
                </InputGroupButton>
                <InputGroupButton
                  size="xs"
                  onClick={handleRegeneratePassword}
                  title="Regenerate password"
                >
                  <RotateCw />
                  <span>Regenerate</span>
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
            <CardTitle className="flex items-center gap-2 font-mono text-sm">
              <Terminal className="size-4 text-muted-foreground" />
              <span>PowerShell Script Desk</span>
            </CardTitle>
            <CardDescription className="font-mono text-xs">
              {activeScriptTab === "ad"
                ? "Active Directory"
                : activeScriptTab === "email"
                  ? "Exchange / Mailbox"
                  : "Exchange Hybrid"}{" "}
              · Target: {username || "not selected"}
            </CardDescription>
            <CardAction className="flex flex-wrap items-center gap-2">
              <TabsList>
                {adRequested && (
                  <TabsTrigger value="ad">AD account</TabsTrigger>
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
                onClick={() => {
                  const targetScript =
                    activeScriptTab === "ad"
                      ? standardScript
                      : activeScriptTab === "email"
                        ? emailScript
                        : exchangeHybridScript;
                  copyToClipboard(targetScript, activeScriptTab);
                }}
              >
                {copiedField === activeScriptTab ? (
                  <Check data-icon="inline-start" />
                ) : (
                  <Copy data-icon="inline-start" />
                )}
                <span>
                  {copiedField === activeScriptTab ? "Copied" : "Copy script"}
                </span>
              </Button>
            </CardAction>
          </CardHeader>

          <CardContent className="w-full bg-zinc-950 p-4 font-mono text-xs leading-6 text-zinc-100 overflow-x-auto min-h-50 max-h-95 selection:bg-primary/30">
            <TabsContent value="ad" className="mt-0 w-full">
              <pre className="w-full whitespace-pre">
                {standardScript ||
                  "# No Active Directory assignment requested."}
              </pre>
            </TabsContent>
            <TabsContent value="email" className="mt-0 w-full">
              <pre className="w-full whitespace-pre">
                {emailScript || "# No Exchange email assignment requested."}
              </pre>
            </TabsContent>
            <TabsContent value="exchange" className="mt-0 w-full">
              <pre className="w-full whitespace-pre">
                {exchangeHybridScript ||
                  "# No Exchange Hybrid command requested."}
              </pre>
            </TabsContent>
          </CardContent>
        </Card>
      </Tabs>

      <AuditTrailCard
        auditTrails={auditTrails}
        isLoading={auditTrailsLoading}
      />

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
