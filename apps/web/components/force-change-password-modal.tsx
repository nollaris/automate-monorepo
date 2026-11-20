"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { ChangePasswordForm } from "@/components/change-password-form";

export interface ForceChangePasswordModalProps {
  isOpen: boolean;
}

export function ForceChangePasswordModal({
  isOpen,
}: ForceChangePasswordModalProps) {
  return (
    <Dialog
      open={isOpen}
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) return;
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="sm:max-w-sm border-0 bg-transparent p-0 ring-0 shadow-none overflow-visible"
        aria-labelledby="force-change-password-title"
      >
        <DialogTitle className="sr-only">
          Change password required
        </DialogTitle>
        <ChangePasswordForm variant="modal" />
      </DialogContent>
    </Dialog>
  );
}
