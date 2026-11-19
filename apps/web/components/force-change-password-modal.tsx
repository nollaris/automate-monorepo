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
        maxWidth="sm"
        showCloseButton={false}
        backdropClassName="bg-graphite/55 dark:bg-black/70 backdrop-blur-sm"
        className="border-0 bg-transparent shadow-none p-0 overflow-visible"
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
