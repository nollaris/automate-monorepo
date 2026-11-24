"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { ChangePasswordForm } from "@/components/change-password-form";
import { KeyRound } from "lucide-react";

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
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-muted-foreground" />
            <span>Password update required</span>
          </DialogTitle>
          <DialogDescription>
            First-time sign-in: set a new password to continue using Automate
            Monorepo.
          </DialogDescription>
        </DialogHeader>

        <ChangePasswordForm variant="modal" />
      </DialogContent>
    </Dialog>
  );
}
