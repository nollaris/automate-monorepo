"use client";

import React from "react";
import { cn } from "@repo/ui/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";

const MAX_WIDTH_CLASS = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  "2xl": "sm:max-w-2xl",
} as const;

export interface AppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  maxWidth?: keyof typeof MAX_WIDTH_CLASS;
  showCloseButton?: boolean;
  preventDismiss?: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * Thin wrapper around shadcn/ui Dialog providing consistent responsive width and header structure.
 */
export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  maxWidth = "md",
  showCloseButton = true,
  preventDismiss = false,
  children,
  className,
}: AppDialogProps) {
  return (
    <Dialog
      open={open}
      disablePointerDismissal={preventDismiss}
      onOpenChange={(next) => {
        if (preventDismiss && !next) return;
        onOpenChange(next);
      }}
    >
      <DialogContent
        showCloseButton={showCloseButton}
        className={cn(
          "max-h-[90dvh] overflow-y-auto rounded-[var(--radius-overlay)]",
          MAX_WIDTH_CLASS[maxWidth],
          className,
        )}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
