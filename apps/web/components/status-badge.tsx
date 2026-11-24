"use client";

import React from "react";
import { cn } from "@repo/ui/lib/utils";
import { Badge } from "@repo/ui/components/badge";

const TONE_CLASSES = {
  ad: {
    badge: "border-ad-blue/30 bg-ad-blue-surface text-ad-blue",
    dot: "bg-ad-blue",
  },
  mailbox: {
    badge: "border-mail-violet/30 bg-mail-violet-surface text-mail-violet",
    dot: "bg-mail-violet",
  },
  done: {
    badge: "border-done/30 bg-done-surface text-done",
    dot: "bg-done",
  },
  pending: {
    badge: "border-pending/40 bg-pending-surface text-pending",
    dot: "bg-pending",
  },
  destructive: {
    badge: "border-destructive/30 bg-destructive-surface text-destructive",
    dot: "bg-destructive",
  },
  neutral: {
    badge: "border-border bg-secondary text-secondary-foreground",
    dot: "bg-muted-foreground",
  },
} as const;

export type StatusBadgeTone = keyof typeof TONE_CLASSES;

export interface StatusBadgeProps extends Omit<
  React.ComponentProps<typeof Badge>,
  "variant"
> {
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  dot?: boolean;
}

/**
 * Semantic Provisioning Desk badge built over shadcn/ui Badge using CSS tokens.
 */
export function StatusBadge({
  tone = "neutral",
  icon,
  dot = false,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  const styles = TONE_CLASSES[tone];

  return (
    <Badge
      variant="outline"
      className={cn("rounded-md gap-1", styles.badge, className)}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("size-1.5 rounded-full shrink-0", styles.dot)}
        />
      )}
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{children}</span>
    </Badge>
  );
}
