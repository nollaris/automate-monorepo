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
      "border-border bg-muted/60 text-foreground dark:bg-muted/40",
    dotClass: "bg-muted-foreground",
  },
  in_progress: {
    label: "กำลังดำเนินการ",
    badgeClass:
      "border-blue-500/35 bg-blue-500/10 text-blue-700 dark:border-blue-400/35 dark:bg-blue-400/15 dark:text-blue-300",
    dotClass: "bg-blue-600 dark:bg-blue-400",
  },
  completed: {
    label: "เสร็จสิ้น",
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300",
    dotClass: "bg-emerald-600 dark:bg-emerald-400",
  },
  cancelled: {
    label: "ยกเลิก",
    badgeClass:
      "border-border bg-secondary text-muted-foreground",
    dotClass: "bg-muted-foreground/60",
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
    badgeClass:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300",
  },
  needs_review: {
    label: "รอตรวจสอบ",
    badgeClass:
      "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300",
  },
  unmatched: {
    label: "ยังไม่จับคู่",
    badgeClass: "border-border bg-muted/40 text-muted-foreground",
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
