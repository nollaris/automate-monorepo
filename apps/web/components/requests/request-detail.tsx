"use client";

import React, { useState, useEffect, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  requestService,
  type UpdateRequesterPayload,
} from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { getListReturnUrl } from "@/lib/list-return-url";
import { generateRandomPassword } from "@/lib/password";
import {
  generateUsernameCandidates,
  isMissingOrNoData,
} from "@/lib/username";
import { copyToClipboard as writeClipboard } from "@/lib/clipboard";
import { formatThaiDateTime } from "@/lib/date";
import type { RequestAuditTrailItem, RequestRecord } from "@/types/domain";
import { useAuth } from "@/providers/auth-provider";
import { useBreadcrumbLabel } from "@/providers/breadcrumb-provider";
import { Alert, AlertDescription, AlertTitle } from "@repo/ui/components/alert";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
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
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { StatusToast } from "@/components/status-toast";
import {
  ENTITLEMENT_SCOPES,
  type EntitlementScopeKey,
} from "@/components/scope-badges";
import { StatusConfirmModal } from "./status-confirm-modal";
import { AuditTrailCard } from "./audit-trail-card";
import { useAdScriptCatalog } from "@/hooks/use-ad-script-catalog";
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
    cardClass: "border-status-active-border bg-status-active-soft/60",
    iconBoxClass: "bg-status-active-soft text-status-active",
    titleClass: "text-foreground",
    descClass: "text-muted-foreground",
  },
  email: {
    description: "อีเมลองค์กรสำหรับติดต่อประสานงาน",
    cardClass: "border-border bg-secondary/60",
    iconBoxClass: "bg-secondary text-secondary-foreground",
    titleClass: "text-foreground",
    descClass: "text-muted-foreground",
  },
  internet: {
    description: "สิทธิ์เชื่อมต่ออินเทอร์เน็ตภายในเครือข่ายโรงพยาบาล",
    cardClass: "border-status-done-border bg-status-done-soft/60",
    iconBoxClass: "bg-status-done-soft text-status-done",
    titleClass: "text-foreground",
    descClass: "text-muted-foreground",
  },
  webapp: {
    description: "สิทธิ์เข้าใช้งานระบบภายในและเว็บแอปพลิเคชันภายนอก",
    cardClass: "border-status-pending-border bg-status-pending-soft/60",
    iconBoxClass: "bg-status-pending-soft text-status-pending",
    titleClass: "text-foreground",
    descClass: "text-muted-foreground",
  },
  vpn: {
    description: "สิทธิ์เชื่อมต่อ VPN สำหรับรังสีแพทย์และงานระยะไกล",
    cardClass: "border-status-rejected-border bg-status-rejected-soft/60",
    iconBoxClass: "bg-status-rejected-soft text-status-rejected",
    titleClass: "text-foreground",
    descClass: "text-muted-foreground",
  },
};

type RequesterFormField = keyof UpdateRequesterPayload;

type RequesterFormValues = Record<RequesterFormField, string>;

const REQUESTER_FORM_INITIAL: RequesterFormValues = {
  name_en: "",
  name_th: "",
  employee_id: "",
  citizen_id: "",
  position: "",
  department: "",
  division: "",
  department_affil: "",
};

function getDetailCacheKeys(
  routeKey: string,
  refNo?: string | null,
  recordId?: number | string | null,
): string[] {
  const keys = [
    routeKey,
    refNo || "",
    recordId != null ? String(recordId) : "",
  ];
  return Array.from(new Set(keys.filter(Boolean)));
}

function buildRequesterFormValues(record: RequestRecord): RequesterFormValues {
  const rawCitizenId = (
    record["เลขที่บัตรประชาชน"] ||
    record.citizen_id ||
    ""
  ).trim();
  const safeCitizenId = rawCitizenId.includes("•") ? "" : rawCitizenId;
  return {
    name_en: (record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "").trim(),
    name_th: (record["ชื่อผู้ขอ (ภาษาไทย)"] || "").trim(),
    employee_id: (record["รหัสพนักงานผู้ขอ"] || "").trim(),
    citizen_id: safeCitizenId,
    position: (record["ตำแหน่ง"] || "").trim(),
    department: (record["แผนก"] || "").trim(),
    division: (record["ฝ่าย"] || "").trim(),
    department_affil: (record["สังกัด"] || "").trim(),
  };
}

interface CopyableInputFieldProps {
  id: string;
  label: string;
  value: string;
  copyValue?: string;
  copiedKey: string;
  copiedField: string | null;
  onCopy: (text: string, field: string) => void;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  isManuallyEdited?: boolean;
  placeholder?: string;
  inputClassName?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  maxLength?: number;
}

function CopyableInputField({
  id,
  label,
  value,
  copyValue,
  copiedKey,
  copiedField,
  onCopy,
  onChange,
  readOnly = false,
  isManuallyEdited = false,
  placeholder,
  inputClassName,
  inputRef,
  maxLength,
}: CopyableInputFieldProps) {
  const textToCopy = copyValue ?? value;
  const isCopied = copiedField === copiedKey;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={id}>{label}</Label>
        {isManuallyEdited && (
          <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
            แก้ไขด้วยมือ
          </Badge>
        )}
      </div>
      <InputGroup className={cn(readOnly && "bg-muted/40")}>
        <InputGroupInput
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          readOnly={readOnly}
          onChange={onChange ? (e) => onChange(e.target.value) : undefined}
          placeholder={placeholder}
          maxLength={maxLength}
          className={cn(
            readOnly && "cursor-default text-muted-foreground",
            inputClassName,
          )}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="xs"
            onClick={() => onCopy(textToCopy, copiedKey)}
            disabled={!textToCopy}
            title={`คัดลอก${label}`}
          >
            {isCopied ? <Check /> : <Copy />}
            <span>{isCopied ? "คัดลอกแล้ว" : "คัดลอก"}</span>
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

export interface RequestDetailViewProps {
  refNoOverride?: string;
  initialRecord?: RequestRecord | null;
  initialAuditTrails?: RequestAuditTrailItem[];
  auditTrailSlot?: React.ReactNode;
  onStatusUpdated?: (refNo: string, newStatus: "pending" | "completed") => void;
  isInline?: boolean;
  allowRequesterEdit?: boolean;
  auditSortOrder?: "asc" | "desc";
  auditScrollable?: boolean;
}

export default function RequestDetailPage({
  refNoOverride,
  initialRecord,
  initialAuditTrails,
  auditTrailSlot,
  onStatusUpdated,
  isInline = false,
  allowRequesterEdit = true,
  auditSortOrder = "desc",
  auditScrollable = true,
}: RequestDetailViewProps = {}) {
  const params = useParams();
  const rawRefNo = refNoOverride || (params?.id as string | undefined);
  const ref_no = rawRefNo ? decodeURIComponent(rawRefNo) : "";

  const { user } = useAuth();
  const adScriptCatalogQuery = useAdScriptCatalog();
  const adScriptCatalog = adScriptCatalogQuery.data ?? null;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [recordOverride, setRecordOverride] = useState<RequestRecord | null>(
    initialRecord || null,
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isStatusHistoryOpen, setIsStatusHistoryOpen] = useState(true);
  const [username, setUsername] = useState<string>("");
  const [isUsernameCustomized, setIsUsernameCustomized] = useState(false);
  const [password, setPassword] = useState<string>("");
  const [activeScriptTab, setActiveScriptTab] = useState<
    "ad" | "email" | "exchange"
  >("ad");
  const [isStatusConfirmOpen, setIsStatusConfirmOpen] = useState(false);
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false);
  const [statusError, setStatusError] = useState("");
  const [statusSuccess, setStatusSuccess] = useState("");
  const [requesterForm, setRequesterForm] = useState<RequesterFormValues>(
    REQUESTER_FORM_INITIAL,
  );
  const [requesterBaseline, setRequesterBaseline] =
    useState<RequesterFormValues>(REQUESTER_FORM_INITIAL);
  const [isEditingRequester, setIsEditingRequester] = useState(false);
  const [requesterSaveError, setRequesterSaveError] = useState("");
  const firstRequesterInputRef = useRef<HTMLInputElement | null>(null);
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
    enabled: !auditTrailSlot && !!targetAuditRef,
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

    const initialRequester = buildRequesterFormValues(record);
    setRequesterForm(initialRequester);
    setRequesterBaseline(initialRequester);
    setIsEditingRequester(false);
    setRequesterSaveError("");

    const cands = generateUsernameCandidates(
      record["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      record["รหัสพนักงานผู้ขอ"],
    );
    setUsername(cands[0] || "");
    setIsUsernameCustomized(false);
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

  const updateRequesterMutation = useMutation({
    mutationFn: ({
      targetRefNo,
      payload,
    }: {
      targetRefNo: string;
      payload: UpdateRequesterPayload;
    }) => requestService.updateRequester(targetRefNo, payload),
  });

  if (loading) {
    return <RequestDetailSkeleton />;
  }

  if (!record) {
    return (
      <div className="rounded-[var(--radius-panel)] border border-border bg-card">
        <EmptyState
          icon={<AlertTriangle />}
          title="ไม่พบข้อมูลคำขอ"
          description={
            <span className="font-mono">
              {detailQuery.error instanceof Error
                ? detailQuery.error.message
                : `เลขที่คำขอ: ${ref_no}`}
            </span>
          }
        />
      </div>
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

      const detailCacheKeys = getDetailCacheKeys(
        ref_no,
        targetRefNo,
        record.id,
      );
      for (const cacheKey of detailCacheKeys) {
        queryClient.setQueryData<{
          record: RequestRecord;
          columns: string[];
        }>(requestKeys.detail(cacheKey), (prev) =>
          prev?.record
            ? { ...prev, record: applyConfirmed(prev.record) }
            : prev,
        );
      }
      if (initialRecord) {
        setRecordOverride((prev) =>
          prev ? applyConfirmed(prev) : applyConfirmed(initialRecord),
        );
      }
      if (onStatusUpdated) {
        onStatusUpdated(targetRefNo, nextStatus);
      }

      await Promise.all([
        ...detailCacheKeys.map((cacheKey) =>
          queryClient.invalidateQueries({
            queryKey: requestKeys.detail(cacheKey),
          }),
        ),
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
          router.replace(getListReturnUrl("/requests"));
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
    void writeClipboard(text);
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
    } else if (adScriptCatalogQuery.isLoading) {
      standardScript = "# กำลังโหลดข้อมูลรูปแบบโรงพยาบาลจากระบบ...";
    } else if (adScriptCatalogQuery.isError) {
      standardScriptError =
        adScriptCatalogQuery.error instanceof Error
          ? adScriptCatalogQuery.error.message
          : "ไม่สามารถโหลดข้อมูลรูปแบบโรงพยาบาลได้";
    } else {
      try {
        standardScript = generateAdScript({
          record,
          catalog: adScriptCatalog,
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
      if (adScriptCatalogQuery.isLoading) {
        emailScript = "# กำลังโหลดข้อมูลรูปแบบโรงพยาบาลจากระบบ...";
      } else if (adScriptCatalogQuery.isError) {
        emailScriptError =
          adScriptCatalogQuery.error instanceof Error
            ? adScriptCatalogQuery.error.message
            : "ไม่สามารถโหลดข้อมูลรูปแบบโรงพยาบาลได้";
      } else {
        try {
          emailScript = generateEmailScript({
            record,
            catalog: adScriptCatalog,
            username,
            displayName: displayName || "",
            department: department || "",
            password,
          });
        } catch (err: unknown) {
          emailScriptError = err instanceof Error ? err.message : String(err);
        }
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
  const canCopyActiveScript = Boolean(
    !isEditingRequester && !activeScriptError && activeScriptText,
  );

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
  if (adScriptCatalog) {
    try {
      emailDomain = resolveBranchMetadataForRecord(
        record,
        adScriptCatalog,
      ).emailDomain;
    } catch {
      emailDomain = "";
    }
  }
  const trimmedUsername = username.trim();
  const emailAddress =
    trimmedUsername && emailDomain ? `${trimmedUsername}@${emailDomain}` : "";

  const rawCitizenId = (
    record["เลขที่บัตรประชาชน"] ||
    record.citizen_id ||
    ""
  ).trim();
  const citizenIdLast4 = (record.citizen_id_last4 || "").trim();
  const citizenIdDisplay = !isMissingOrNoData(rawCitizenId)
    ? rawCitizenId
    : !isMissingOrNoData(citizenIdLast4)
      ? `•••••••••${citizenIdLast4}`
      : "";

  const canEditRequester =
    allowRequesterEdit &&
    (user?.role === "admin" || (user?.role === "operator" && !isCompleted));

  const manuallyEditedFields = new Set(record.manually_edited_fields || []);
  const isFieldManuallyEdited = (field: RequesterFormField): boolean => {
    if (field === "citizen_id") {
      return (
        manuallyEditedFields.has("citizen_id") ||
        manuallyEditedFields.has("citizen_id_hash") ||
        manuallyEditedFields.has("citizen_id_last4")
      );
    }
    return manuallyEditedFields.has(field);
  };

  const dirtyRequesterPayload: UpdateRequesterPayload = {};
  (Object.keys(REQUESTER_FORM_INITIAL) as RequesterFormField[]).forEach(
    (key) => {
      if (requesterForm[key] !== requesterBaseline[key]) {
        dirtyRequesterPayload[key] = requesterForm[key];
      }
    },
  );
  const isRequesterDirty = Object.keys(dirtyRequesterPayload).length > 0;

  const handleRequesterFieldChange = (
    field: RequesterFormField,
    value: string,
  ) => {
    setRequesterSaveError("");
    setRequesterForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleStartRequesterEdit = () => {
    if (!canEditRequester) return;
    setRequesterSaveError("");
    setIsEditingRequester(true);
    requestAnimationFrame(() => {
      firstRequesterInputRef.current?.focus();
    });
  };

  const handleCancelRequesterEdit = () => {
    setRequesterForm(requesterBaseline);
    setRequesterSaveError("");
    setIsEditingRequester(false);
  };

  const handleSaveRequesterEdit = async () => {
    const targetRefNo = record["Ref No"] || ref_no;
    if (!targetRefNo || !isRequesterDirty || updateRequesterMutation.isPending)
      return;
    setRequesterSaveError("");
    setStatusSuccess("");

    try {
      const res = await updateRequesterMutation.mutateAsync({
        targetRefNo,
        payload: dirtyRequesterPayload,
      });
      const updatedRecord = res.record;
      const nextValues = buildRequesterFormValues(updatedRecord);
      setRequesterForm(nextValues);
      setRequesterBaseline(nextValues);
      setIsEditingRequester(false);
      if (!isUsernameCustomized) {
        const nextCandidates = generateUsernameCandidates(
          updatedRecord["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
          updatedRecord["รหัสพนักงานผู้ขอ"],
        );
        setUsername(nextCandidates[0] || "");
      }

      const detailCacheKeys = getDetailCacheKeys(
        ref_no,
        updatedRecord["Ref No"] || targetRefNo,
        updatedRecord.id ?? record.id,
      );
      for (const cacheKey of detailCacheKeys) {
        queryClient.setQueryData<{
          record: RequestRecord;
          columns: string[];
        }>(requestKeys.detail(cacheKey), {
          record: updatedRecord,
          columns: res.columns,
        });
      }
      if (initialRecord) {
        setRecordOverride(updatedRecord);
      }

      await Promise.all([
        ...detailCacheKeys.map((cacheKey) =>
          queryClient.invalidateQueries({
            queryKey: requestKeys.detail(cacheKey),
          }),
        ),
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() }),
      ]);

      setStatusSuccess("บันทึกข้อมูลผู้ขอเรียบร้อยแล้ว");
    } catch (err: unknown) {
      setRequesterSaveError(
        err instanceof Error && err.message
          ? err.message
          : "ไม่สามารถบันทึกข้อมูลผู้ขอได้ กรุณาลองใหม่อีกครั้ง",
      );
    }
  };

  const grantedScopes = ENTITLEMENT_SCOPES.filter((scope) => {
    const val = record[scope.recordKey];
    return typeof val === "string" && val.trim().toUpperCase() === "Y";
  });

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
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono">{record["Ref No"]}</span>
            <StatusBadge
              status={isCompleted ? "completed" : "pending"}
              label={isCompleted ? "เสร็จสิ้น" : "รอดำเนินการ"}
            />
            {record["ประเภทการขอ"] && (
              <Badge
                variant="outline"
                className="rounded-[var(--radius-panel)] border-primary/25 bg-primary/10 text-primary"
              >
                {record["ประเภทการขอ"]}
              </Badge>
            )}
            {hasSubmitter && (
              <Badge
                variant="secondary"
                className="rounded-[var(--radius-panel)]"
              >
                ขอแทน
              </Badge>
            )}
          </span>
        }
        meta={
          <>
            <span>
              สร้างเมื่อ{" "}
              <span className="font-mono font-medium text-foreground">
                {formatThaiDateTime(record.created_at)}
              </span>
            </span>
            {isCompleted &&
              (record.completed_by_username || record.completed_at) && (
                <span className="font-medium text-foreground">
                  ปิดงานโดย {record.completed_by_username || "ระบบ"}
                  {record.completed_at
                    ? ` (${formatThaiDateTime(record.completed_at)})`
                    : ""}
                </span>
              )}
            {record.assignees && record.assignees.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>ผู้รับผิดชอบ:</span>
                {record.assignees.map((asg) => (
                  <Badge
                    key={asg.user_id}
                    variant="outline"
                    title={asg.full_name || asg.username}
                    className="rounded-[var(--radius-panel)] font-mono"
                  >
                    {asg.username}
                  </Badge>
                ))}
              </span>
            )}
          </>
        }
        actions={
          <>
            {!isCompleted && canEdit && (
              <Button
                type="button"
                size="sm"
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
                size="sm"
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
          </>
        }
      />

      {/* Section 1: Requester Information */}
      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-6 py-4">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <UserIcon className="size-4 text-muted-foreground" />
            <span>ข้อมูลผู้ขอ</span>
          </h2>
          {canEditRequester && (
            <div className="flex items-center gap-2">
              {!isEditingRequester ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleStartRequesterEdit}
                >
                  แก้ไข
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={updateRequesterMutation.isPending}
                    onClick={handleCancelRequesterEdit}
                  >
                    ยกเลิก
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !isRequesterDirty || updateRequesterMutation.isPending
                    }
                    onClick={handleSaveRequesterEdit}
                  >
                    {updateRequesterMutation.isPending
                      ? "กำลังบันทึก..."
                      : "บันทึก"}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="space-y-5 p-6">
          {requesterSaveError && (
            <Alert variant="destructive">
              <AlertTriangle />
              <AlertDescription>{requesterSaveError}</AlertDescription>
            </Alert>
          )}
          {proxyParseWarning && (
            <Alert>
              <AlertTriangle />
              <AlertTitle>หมายเหตุการวิเคราะห์ผู้ยื่นคำขอแทน</AlertTitle>
              <AlertDescription>{proxyParseWarning}</AlertDescription>
            </Alert>
          )}

          {hasSubmitter && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-panel)] border border-border bg-muted/40 px-4 py-3 text-xs">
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
            <CopyableInputField
              inputRef={firstRequesterInputRef}
              id="requester-name-en-input"
              label="ชื่อ-นามสกุลภาษาอังกฤษ"
              value={requesterForm.name_en}
              copiedKey="req_name_en"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("name_en", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("name_en")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <CopyableInputField
              id="requester-name-th-input"
              label="ชื่อ-นามสกุลภาษาไทย"
              value={requesterForm.name_th}
              copiedKey="req_name_th"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("name_th", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("name_th")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <CopyableInputField
              id="requester-emp-id-input"
              label="รหัสพนักงาน"
              value={requesterForm.employee_id}
              copiedKey="emp_id"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("employee_id", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("employee_id")}
              placeholder="ไม่ได้ระบุ"
              inputClassName="font-mono"
              maxLength={64}
            />

            <CopyableInputField
              id="requester-citizen-id-input"
              label="เลขบัตรประชาชน"
              value={requesterForm.citizen_id}
              copyValue={requesterForm.citizen_id || citizenIdDisplay}
              copiedKey="req_citizen_id"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("citizen_id", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("citizen_id")}
              placeholder={citizenIdDisplay || "ไม่ได้ระบุ"}
              inputClassName="font-mono"
              maxLength={32}
            />

            <CopyableInputField
              id="requester-position-input"
              label="ตำแหน่ง"
              value={requesterForm.position}
              copiedKey="req_position"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("position", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("position")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <CopyableInputField
              id="requester-department-input"
              label="แผนก"
              value={requesterForm.department}
              copiedKey="req_department"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("department", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("department")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <CopyableInputField
              id="requester-division-input"
              label="ฝ่าย"
              value={requesterForm.division}
              copiedKey="req_division"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) => handleRequesterFieldChange("division", val)}
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("division")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <CopyableInputField
              id="requester-affil-input"
              label="สังกัด"
              value={requesterForm.department_affil}
              copiedKey="req_affil"
              copiedField={copiedField}
              onCopy={copyToClipboard}
              onChange={(val) =>
                handleRequesterFieldChange("department_affil", val)
              }
              readOnly={!canEditRequester || !isEditingRequester}
              isManuallyEdited={isFieldManuallyEdited("department_affil")}
              placeholder="ไม่มีข้อมูล"
              maxLength={255}
            />

            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">
                สาขาโรงพยาบาล
              </p>
              {hospitalsList.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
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
        </div>
      </section>

      {/* Section 2: Entitlements & Purpose */}
      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="border-b border-border px-6 py-4">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <Shield className="size-4 text-muted-foreground" />
            <span>สิทธิ์ที่ขอใช้งานและหมายเหตุ</span>
          </h2>
        </div>

        <div className="space-y-6 p-6">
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
                        "flex items-center gap-3 rounded-[var(--radius-panel)] border p-3.5",
                        meta.cardClass,
                      )}
                    >
                      <div
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-panel)]",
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
            <div className="rounded-[var(--radius-panel)] border border-border bg-muted/40 p-4 text-sm leading-relaxed text-foreground">
              {hasAdditionalNotes ? (
                <span className="whitespace-pre-wrap">{additionalNotes}</span>
              ) : (
                <span className="italic text-muted-foreground">
                  ไม่ได้ระบุหมายเหตุเพิ่มเติม
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Section: Account Provisioning Credentials */}

      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="space-y-1 border-b border-border px-6 py-4">
          <h2 className="font-heading text-sm font-semibold text-foreground">
            ข้อมูลบัญชีสำหรับสร้างสิทธิ์
          </h2>
          <p className="text-xs text-muted-foreground">
            ปรับชื่อผู้ใช้หรือสุ่มรหัสผ่านชั่วคราวก่อนคัดลอกคำสั่ง
          </p>
        </div>
        <div
          className={cn(
            "p-6",
            adRequested && emailRequested
              ? "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
              : adRequested || emailRequested
                ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
                : "grid grid-cols-1 gap-4",
          )}
        >
          {adRequested && (
            <div className="space-y-1.5">
              <Label htmlFor="sam-account-name-input">ชื่อผู้ใช้</Label>
              <InputGroup>
                <InputGroupInput
                  id="sam-account-name-input"
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setIsUsernameCustomized(true);
                  }}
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
        </div>
      </section>

      <Tabs
        value={activeScriptTab}
        onValueChange={(val) => {
          if (val) setActiveScriptTab(val as "ad" | "email" | "exchange");
        }}
        className="w-full"
      >
        <section className="w-full overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
            <div className="space-y-0.5">
              <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
                <Terminal className="size-4 text-muted-foreground" />
                <span>ชุดคำสั่งจัดการบัญชี</span>
              </h2>
              <p className="font-mono text-xs text-muted-foreground">
                {activeScriptTab === "ad"
                  ? "Active Directory"
                  : activeScriptTab === "email"
                    ? "Exchange / Mailbox"
                    : "Exchange Hybrid"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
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
                  isEditingRequester
                    ? "กรุณาบันทึกหรือยกเลิกการแก้ไขข้อมูลผู้ขอก่อนคัดลอกคำสั่ง"
                    : activeScriptError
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
            </div>
          </div>

          {activeScriptError && (
            <div className="border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
              ไม่สามารถสร้างคำสั่งได้: {activeScriptError}
            </div>
          )}

          <div className="min-h-50 max-h-95 w-full overflow-x-auto bg-zinc-950 p-4 font-mono text-xs leading-6 text-zinc-100 selection:bg-primary/30">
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
          </div>
        </section>
      </Tabs>

      {/* Collapsible Status History (Automate Audit Trails) */}
      {auditTrailSlot ?? (
        <section className="w-full overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
          <button
            type="button"
            onClick={() => setIsStatusHistoryOpen((prev) => !prev)}
            aria-expanded={isStatusHistoryOpen}
            className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                ประวัติสถานะ
              </h2>
              {!auditTrailsLoading && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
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
            <div className="border-t border-border p-4 sm:p-5">
              <AuditTrailCard
                auditTrails={auditTrails}
                isLoading={auditTrailsLoading}
                embedded
                sortOrder={auditSortOrder}
                scrollable={auditScrollable}
              />
            </div>
          )}
        </section>
      )}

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
