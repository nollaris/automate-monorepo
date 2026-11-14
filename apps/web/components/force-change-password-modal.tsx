"use client";

import React from "react";
import { ChangePasswordForm } from "@/components/change-password-form";

export interface ForceChangePasswordModalProps {
  isOpen: boolean;
}

export function ForceChangePasswordModal({
  isOpen,
}: ForceChangePasswordModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="force-change-password-title"
    >
      {/* Non-dismissible blurred backdrop */}
      <div
        className="fixed inset-0 bg-[#1d2330]/55 dark:bg-[#0b0e14]/70 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-sm max-h-[90dvh] overflow-y-auto">
        <ChangePasswordForm variant="modal" />
      </div>
    </div>
  );
}
