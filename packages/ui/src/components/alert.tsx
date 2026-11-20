"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";
import { cn } from "../lib/utils";

const alertVariants = cva(
  "p-3 rounded-md text-xs border flex items-center justify-between gap-2",
  {
    variants: {
      variant: {
        info: "bg-ad-blue-surface text-ad-blue border-ad-blue/30",
        success: "bg-done-surface text-done border-done/30",
        warning: "bg-pending-surface text-pending border-pending/30",
        error: "bg-destructive/10 text-destructive border-destructive/30",
        destructive:
          "bg-destructive/10 text-destructive border-destructive/30",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  type?: "success" | "error" | "warning" | "info";
  message?: string;
  onClose?: () => void;
}

export function Alert({
  type = "info",
  variant,
  message,
  onClose,
  className,
  children,
  ...props
}: AlertProps) {
  const resolvedVariant = variant ?? type;
  if (!message && !children) return null;

  const IconComponent = {
    success: CheckCircle2,
    error: AlertCircle,
    destructive: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  }[resolvedVariant ?? "info"];

  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(alertVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <IconComponent className="w-4 h-4 shrink-0" />
        {message ? (
          <span className="font-medium truncate">{message}</span>
        ) : (
          children
        )}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss alert"
          className="w-6 h-6 rounded text-current hover:opacity-75 flex items-center justify-center transition shrink-0 ml-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}

export function AlertTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h5
      data-slot="alert-title"
      className={cn("font-semibold leading-none tracking-tight", className)}
      {...props}
    />
  );
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-xs opacity-90", className)}
      {...props}
    />
  );
}
