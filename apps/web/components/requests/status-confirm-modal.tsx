"use client";

import React from "react";
import type { RequestRecord } from "@/types/domain";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Spinner } from "@repo/ui/components/spinner";

export interface StatusConfirmModalProps {
  record: RequestRecord | null;
  isOpen: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (ref_no: string) => void | Promise<void>;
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

  const title = isCurrentlyCompleted
    ? "เปิดคำขอกลับมารอดำเนินการ"
    : "ยืนยันการดำเนินการเสร็จสิ้น";

  const confirmLabel = isCurrentlyCompleted
    ? "เปิดคำขอใหม่"
    : "ยืนยันเสร็จสิ้น";

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) onClose();
      }}
    >
      <DialogContent className="rounded-[var(--radius-overlay)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {isCurrentlyCompleted
              ? "การดำเนินการนี้จะย้ายคำขอกลับไปยังคิวรอดำเนินการเพื่อให้เจ้าหน้าที่จัดการต่อ"
              : "ยืนยันว่าการเปิดสิทธิ์สำหรับคำขอนี้เสร็จสมบูรณ์แล้ว และเปลี่ยนสถานะเป็นเสร็จสิ้น"}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            ยกเลิก
          </Button>
          <Button
            type="button"
            disabled={isLoading}
            onClick={() => void onConfirm(record["Ref No"])}
          >
            {isLoading && <Spinner data-icon="inline-start" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
