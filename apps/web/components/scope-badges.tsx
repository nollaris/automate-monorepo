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
      "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:border-blue-400/30 dark:bg-blue-400/15 dark:text-blue-300",
    iconClass: "text-blue-600 dark:text-blue-400",
    Icon: Server,
  },
  {
    id: "email",
    recordKey: "E-mail (มีค่าใช้จ่าย)",
    shortLabel: "Mailbox",
    detailLabel: "Mailbox",
    title: "กล่องจดหมาย Exchange Online / O365",
    badgeClass:
      "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/15 dark:text-violet-300",
    iconClass: "text-violet-600 dark:text-violet-400",
    Icon: Mail,
  },
  {
    id: "internet",
    recordKey: "Internet",
    shortLabel: "Net",
    detailLabel: "Internet",
    title: "สิทธิ์ใช้งาน Internet",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300",
    iconClass: "text-emerald-600 dark:text-emerald-400",
    Icon: Wifi,
  },
  {
    id: "webapp",
    recordKey: "External Web App",
    shortLabel: "Web",
    detailLabel: "Web App",
    title: "สิทธิ์ใช้งาน External Web App",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300",
    iconClass: "text-amber-600 dark:text-amber-400",
    Icon: Globe,
  },
  {
    id: "vpn",
    recordKey: "VPN (เฉพาะรังสีแพทย์)",
    shortLabel: "VPN",
    detailLabel: "VPN",
    title: "VPN สำหรับรังสีแพทย์",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/15 dark:text-rose-300",
    iconClass: "text-rose-600 dark:text-rose-400",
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
