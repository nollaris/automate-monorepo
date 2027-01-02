"use client";

import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { ChangePasswordForm } from "./change-password-form";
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
      <DialogContent
        showCloseButton={false}
        className="rounded-[var(--radius-overlay)] sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="size-4 text-muted-foreground" />
            <span>จำเป็นต้องเปลี่ยนรหัสผ่าน</span>
          </DialogTitle>
          <DialogDescription>
            เข้าสู่ระบบครั้งแรก กรุณาตั้งรหัสผ่านใหม่เพื่อใช้งานระบบต่อ
          </DialogDescription>
        </DialogHeader>

        <ChangePasswordForm variant="modal" />
      </DialogContent>
    </Dialog>
  );
}
