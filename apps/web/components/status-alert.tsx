"use client";

import React from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@repo/ui/components/alert";
import { Button } from "@repo/ui/components/button";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

const TONE_CONFIG = {
  error: {
    variant: "destructive" as const,
    icon: AlertCircle,
    className: "border-destructive/30 bg-destructive-surface text-destructive",
  },
  success: {
    variant: "default" as const,
    icon: CheckCircle2,
    className: "border-done/30 bg-done-surface text-done",
  },
  warning: {
    variant: "default" as const,
    icon: AlertTriangle,
    className: "border-pending/40 bg-pending-surface text-pending",
  },
  info: {
    variant: "default" as const,
    icon: Info,
    className: "border-ad-blue/30 bg-ad-blue-surface text-primary",
  },
} as const;

export interface StatusAlertProps {
  tone?: keyof typeof TONE_CONFIG;
  title?: string;
  message: string;
  onClose?: () => void;
  className?: string;
}

/**
 * Semantic status alert built over shadcn/ui Alert using Provisioning Desk color tokens.
 */
export function StatusAlert({
  tone = "info",
  title,
  message,
  onClose,
  className,
}: StatusAlertProps) {
  const config = TONE_CONFIG[tone];
  const Icon = config.icon;

  return (
    <Alert variant={config.variant} className={cn(config.className, className)}>
      <Icon className="size-4" />
      {title && (
        <AlertTitle className="text-xs font-semibold">{title}</AlertTitle>
      )}
      <AlertDescription className="text-xs text-current">
        {message}
      </AlertDescription>
      {onClose && (
        <AlertAction>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onClose}
            aria-label="Dismiss alert"
            className="text-current hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="size-3.5" />
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
