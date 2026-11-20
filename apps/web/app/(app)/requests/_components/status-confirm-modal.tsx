"use client";

import React from "react";
import type { RequestRecord } from "@/types";
import { Button } from "@repo/ui/components/button";
import { AppDialog } from "@/components/app-dialog";
import { LoadingButton } from "@/components/loading-button";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";

export interface StatusConfirmModalProps {
  record: RequestRecord | null;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (ref_no: string) => void;
}

export const StatusConfirmModal: React.FC<StatusConfirmModalProps> = ({
  record,
  isOpen,
  isLoading = false,
  onClose,
  onConfirm,
}) => {
  if (!record) return null;

  const isCurrentlyCompleted = record.status === "completed";
  const requesterName =
    record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
    record["ชื่อผู้ขอ (ภาษาไทย)"] ||
    "Unknown Requester";

  const title = isCurrentlyCompleted
    ? "Reopen request as Pending"
    : "Mark request as Provisioned";

  const confirmLabel = isCurrentlyCompleted
    ? "Reopen as Pending"
    : "Mark Provisioned";

  return (
    <AppDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
      preventDismiss={isLoading}
      title={title}
      maxWidth="sm"
    >
      <div className="space-y-4">
        <div className="rounded-md border border-border bg-background/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-foreground">
              {record["Ref No"]}
            </span>
            {record["รหัสพนักงานผู้ขอ"] && (
              <span className="font-mono text-[11px] text-muted-foreground">
                ID: #{record["รหัสพนักงานผู้ขอ"]}
              </span>
            )}
          </div>
          <p className="text-xs text-foreground font-medium">
            {requesterName}
          </p>

          <div className="flex items-center gap-2 pt-1 text-[11px] font-medium">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                isCurrentlyCompleted
                  ? "border-done/30 bg-done-surface text-done"
                  : "border-pending/30 bg-pending-surface text-pending"
              }`}
            >
              {isCurrentlyCompleted ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <Clock className="w-3 h-3" />
              )}
              <span>{isCurrentlyCompleted ? "Provisioned" : "Pending"}</span>
            </span>

            <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />

            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                isCurrentlyCompleted
                  ? "border-pending/30 bg-pending-surface text-pending"
                  : "border-done/30 bg-done-surface text-done"
              }`}
            >
              {isCurrentlyCompleted ? (
                <Clock className="w-3 h-3" />
              ) : (
                <CheckCircle2 className="w-3 h-3" />
              )}
              <span>{isCurrentlyCompleted ? "Pending" : "Provisioned"}</span>
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
          {isCurrentlyCompleted
            ? "This will move the request back to the Pending queue so provisioning work can continue."
            : "Confirm that account provisioning for this request is finished and mark it as Provisioned."}
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <LoadingButton
            type="button"
            variant="default"
            tone={isCurrentlyCompleted ? undefined : "done"}
            size="sm"
            isLoading={isLoading}
            onClick={() => onConfirm(record["Ref No"])}
          >
            {confirmLabel}
          </LoadingButton>
        </div>
      </div>
    </AppDialog>
  );
};
