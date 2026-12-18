"use client";

import React from "react";
import type { RequestRecord } from "@/types/domain";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Spinner } from "@repo/ui/components/spinner";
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
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {isCurrentlyCompleted
              ? "This will move the request back to the Pending queue so provisioning work can continue."
              : "Confirm that account provisioning for this request is finished and mark it as Provisioned."}
          </DialogDescription>
        </DialogHeader>

        <Card size="sm">
          <CardContent className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold">
                {record["Ref No"]}
              </span>
              {record["รหัสพนักงานผู้ขอ"] && (
                <span className="font-mono text-xs text-muted-foreground">
                  ID: #{record["รหัสพนักงานผู้ขอ"]}
                </span>
              )}
            </div>
            <p className="text-xs font-medium">{requesterName}</p>

            <div className="flex items-center gap-2 pt-1">
              <Badge variant={isCurrentlyCompleted ? "secondary" : "outline"}>
                {isCurrentlyCompleted ? (
                  <CheckCircle2 data-icon="inline-start" />
                ) : (
                  <Clock data-icon="inline-start" />
                )}
                {isCurrentlyCompleted ? "Provisioned" : "Pending"}
              </Badge>

              <ArrowRight className="size-3.5 text-muted-foreground" />

              <Badge variant={isCurrentlyCompleted ? "outline" : "secondary"}>
                {isCurrentlyCompleted ? (
                  <Clock data-icon="inline-start" />
                ) : (
                  <CheckCircle2 data-icon="inline-start" />
                )}
                {isCurrentlyCompleted ? "Pending" : "Provisioned"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isLoading}
            onClick={() => onConfirm(record["Ref No"])}
          >
            {isLoading && <Spinner data-icon="inline-start" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
