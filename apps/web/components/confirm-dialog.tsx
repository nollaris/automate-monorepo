"use client";

import React from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loadingLabel?: string;
  isLoading?: boolean;
  destructive?: boolean;
  size?: "default" | "sm";
  /** Hide the confirm action when the operation is blocked (e.g., linked records exist). */
  showConfirm?: boolean;
  onConfirm?: () => void;
}

/**
 * Reusable confirmation dialog built on shadcn/ui AlertDialog.
 * Prevents dismissal while an async action is in progress.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "ยืนยัน",
  cancelLabel = "ยกเลิก",
  loadingLabel = "กำลังดำเนินการ...",
  isLoading = false,
  destructive = false,
  size = "default",
  showConfirm = true,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (isLoading) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent
        size={size}
        className="rounded-[var(--radius-overlay)]"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isLoading}>
            {cancelLabel}
          </AlertDialogCancel>
          {showConfirm && (
            <AlertDialogAction
              variant={destructive ? "destructive" : "default"}
              disabled={isLoading}
              onClick={onConfirm}
            >
              {isLoading ? loadingLabel : confirmLabel}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
