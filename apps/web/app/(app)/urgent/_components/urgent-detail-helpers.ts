import type { UrgentMatchStatus, UrgentStatus } from "@/lib/api/urgent";
import {
  ENTITLEMENT_SCOPES,
  type EntitlementScopeConfig,
} from "@/components/scope-badges";

export const URGENT_REQ_TYPES = [
  "ขอ Username",
  "ขอ Reset Password",
  "ขอเพิ่ม/เปลี่ยนสิทธิ์",
  "ขอยกเลิกผู้ใช้",
  "ไม่ระบุ",
] as const;

export const URGENT_ACCOUNT_OPTIONS = [
  { code: "AD", label: "AD (Domain)" },
  { code: "EMAIL", label: "Email" },
  { code: "INTERNET", label: "Internet" },
  { code: "EXT_WEB_APP", label: "External Web App" },
  { code: "VPN", label: "VPN" },
] as const;

export const URGENT_STATUS_META: Record<
  UrgentStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  pending: {
    label: "รอดำเนินการ",
    badgeClass:
      "border-status-neutral-border bg-status-neutral-soft text-status-neutral",
    dotClass: "bg-status-neutral",
  },
  in_progress: {
    label: "กำลังดำเนินการ",
    badgeClass:
      "border-status-active-border bg-status-active-soft text-status-active",
    dotClass: "bg-status-active",
  },
  completed: {
    label: "เสร็จสิ้น",
    badgeClass: "border-status-done-border bg-status-done-soft text-status-done",
    dotClass: "bg-status-done",
  },
  cancelled: {
    label: "ยกเลิก",
    badgeClass:
      "border-status-neutral-border bg-status-neutral-soft text-status-neutral",
    dotClass: "bg-status-neutral",
  },
};

export const URGENT_MATCH_META: Record<
  UrgentMatchStatus,
  {
    label: string;
    badgeClass: string;
  }
> = {
  matched: {
    label: "จับคู่แล้ว",
    badgeClass: "border-status-done-border bg-status-done-soft text-status-done",
  },
  needs_review: {
    label: "รอตรวจสอบ",
    badgeClass:
      "border-status-pending-border bg-status-pending-soft text-status-pending",
  },
  unmatched: {
    label: "ยังไม่จับคู่",
    badgeClass:
      "border-status-neutral-border bg-status-neutral-soft text-status-neutral",
  },
};

const SCOPE_BY_ID = new Map(
  ENTITLEMENT_SCOPES.map((scope) => [scope.id.toLowerCase(), scope]),
);

const ACCOUNT_CODE_TO_SCOPE_ID: Record<string, string> = {
  ad: "ad",
  email: "email",
  internet: "internet",
  webapp: "webapp",
  ext_web_app: "webapp",
  vpn: "vpn",
};

export function resolveAccountScope(
  code: string,
): EntitlementScopeConfig | undefined {
  const key = code.trim().toLowerCase();
  const mappedId = ACCOUNT_CODE_TO_SCOPE_ID[key] ?? key;
  return SCOPE_BY_ID.get(mappedId);
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
