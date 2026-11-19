"use client";

import React from "react";
import type { RequestRecord } from "@/types";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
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
    <Modal
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      title={title}
      maxWidth="sm"
    >
      <div className="space-y-4">
        <div className="rounded-md border border-[#e2e2dc] dark:border-[#283244] bg-[#f6f6f3]/70 dark:bg-[#11151c]/70 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
              {record["Ref No"]}
            </span>
            {record["รหัสพนักงานผู้ขอ"] && (
              <span className="font-mono text-[11px] text-[#667085] dark:text-[#94a3b8]">
                ID: #{record["รหัสพนักงานผู้ขอ"]}
              </span>
            )}
          </div>
          <p className="text-xs text-[#1d2330] dark:text-[#f3f4f6] font-medium">
            {requesterName}
          </p>

          <div className="flex items-center gap-2 pt-1 text-[11px] font-medium">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                isCurrentlyCompleted
                  ? "border-[#1f8f5f]/30 bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f]"
                  : "border-[#d98a00]/30 bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00]"
              }`}
            >
              {isCurrentlyCompleted ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <Clock className="w-3 h-3" />
              )}
              <span>{isCurrentlyCompleted ? "Provisioned" : "Pending"}</span>
            </span>

            <ArrowRight className="w-3.5 h-3.5 text-[#667085] dark:text-[#94a3b8]" />

            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border ${
                isCurrentlyCompleted
                  ? "border-[#d98a00]/30 bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00]"
                  : "border-[#1f8f5f]/30 bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f]"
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

        <p className="text-xs text-[#667085] dark:text-[#94a3b8] leading-relaxed max-w-prose">
          {isCurrentlyCompleted
            ? "This will move the request back to the Pending queue so provisioning work can continue."
            : "Confirm that account provisioning for this request is finished and mark it as Provisioned."}
        </p>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e2e2dc] dark:border-[#283244]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant={isCurrentlyCompleted ? "primary" : "success"}
            size="sm"
            isLoading={isLoading}
            onClick={() => onConfirm(record["Ref No"])}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
