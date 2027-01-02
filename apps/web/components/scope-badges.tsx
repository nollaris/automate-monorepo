import React from "react";
import type { RequestRecord } from "@/types/domain";
import { Badge } from "@repo/ui/components/badge";
import { Globe, Mail, Server, Shield, Wifi } from "lucide-react";

export type EntitlementScopeKey =
  "ad" | "email" | "internet" | "webapp" | "vpn";

export interface EntitlementScopeConfig {
  id: EntitlementScopeKey;
  recordKey: keyof RequestRecord;
  shortLabel: string;
  detailLabel: string;
  title: string;
  badgeClass: string;
  iconClass: string;
  Icon: React.ComponentType<{ className?: string }>;
}

export const ENTITLEMENT_SCOPES: EntitlementScopeConfig[] = [
  {
    id: "ad",
    recordKey: "Domain Phyathai (AD)",
    shortLabel: "AD",
    detailLabel: "AD Domain",
    title: "บัญชี Active Directory",
    badgeClass:
      "rounded-[var(--radius-panel)] border-status-active-border bg-status-active-soft text-status-active",
    iconClass: "text-status-active",
    Icon: Server,
  },
  {
    id: "email",
    recordKey: "E-mail (มีค่าใช้จ่าย)",
    shortLabel: "Mailbox",
    detailLabel: "Mailbox",
    title: "กล่องจดหมาย Exchange Online / O365",
    badgeClass:
      "rounded-[var(--radius-panel)] border-border bg-secondary text-secondary-foreground",
    iconClass: "text-muted-foreground",
    Icon: Mail,
  },
  {
    id: "internet",
    recordKey: "Internet",
    shortLabel: "Net",
    detailLabel: "Internet",
    title: "สิทธิ์ใช้งาน Internet",
    badgeClass:
      "rounded-[var(--radius-panel)] border-status-done-border bg-status-done-soft text-status-done",
    iconClass: "text-status-done",
    Icon: Wifi,
  },
  {
    id: "webapp",
    recordKey: "External Web App",
    shortLabel: "Web",
    detailLabel: "Web App",
    title: "สิทธิ์ใช้งาน External Web App",
    badgeClass:
      "rounded-[var(--radius-panel)] border-status-pending-border bg-status-pending-soft text-status-pending",
    iconClass: "text-status-pending",
    Icon: Globe,
  },
  {
    id: "vpn",
    recordKey: "VPN (เฉพาะรังสีแพทย์)",
    shortLabel: "VPN",
    detailLabel: "VPN",
    title: "VPN สำหรับรังสีแพทย์",
    badgeClass:
      "rounded-[var(--radius-panel)] border-status-rejected-border bg-status-rejected-soft text-status-rejected",
    iconClass: "text-status-rejected",
    Icon: Shield,
  },
];

export function ScopeBadgesList({
  record,
  variant = "compact",
}: {
  record: RequestRecord;
  variant?: "compact" | "detail";
}) {
  const granted = ENTITLEMENT_SCOPES.filter((scope) => {
    const val = record[scope.recordKey];
    return typeof val === "string" && val.trim().toUpperCase() === "Y";
  });

  if (granted.length === 0) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-1 whitespace-nowrap">
      {granted.map(
        ({
          id,
          shortLabel,
          detailLabel,
          title,
          badgeClass,
          iconClass,
          Icon,
        }) => (
          <Badge
            key={id}
            variant="outline"
            title={title}
            className={badgeClass}
          >
            <Icon data-icon="inline-start" className={iconClass} />
            {variant === "detail" ? detailLabel : shortLabel}
          </Badge>
        ),
      )}
    </div>
  );
}
