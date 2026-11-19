"use client";

import React from "react";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import type { RequestRecord } from "@/types";
import { formatThaiDateTime } from "@/lib/date";
import {
  ExternalLink,
  Check,
  Minus,
  User,
  Building,
  Calendar,
  Shield,
} from "lucide-react";
import Link from "next/link";

interface RequestDetailModalProps {
  isOpen: boolean;
  record: RequestRecord | null;
  onClose: () => void;
}

export const RequestDetailModal: React.FC<RequestDetailModalProps> = ({
  isOpen,
  record,
  onClose,
}) => {
  if (!record) return null;

  const isCompleted = record.status === "completed";

  const renderServiceItem = (label: string, value?: string) => {
    const isYes =
      value === "Yes" || value === "ขอ" || value === "✓" || value === "true";
    return (
      <div className="flex items-center justify-between p-2.5 rounded-md border border-border bg-muted/40">
        <span className="text-xs text-muted-foreground font-medium">
          {label}
        </span>
        {isYes ? (
          <span className="inline-flex items-center gap-1 text-done text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            <span>Requested</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs font-medium">
            <Minus className="w-3.5 h-3.5" />
            <span>None</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <div className="flex items-center gap-2">
          <span className="font-mono text-primary">
            {record["Ref No"]}
          </span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
              isCompleted
                ? "bg-done-surface text-done border border-done/30"
                : "bg-pending-surface text-pending border border-pending/30"
            }`}
          >
            {isCompleted ? "Completed" : "Pending"}
          </span>
        </div>
      }
      maxWidth="2xl"
    >
      <div className="space-y-5">
        {/* Basic requester details */}
        <div className="p-4 rounded-md border border-border bg-muted/40 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tracking-tight">
            <User className="w-3.5 h-3.5" />
            <span>Requester Profile</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground block">
                Name (Thai):
              </span>
              <span className="font-medium text-foreground">
                {record["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Name (English):
              </span>
              <span className="font-medium text-foreground">
                {record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Employee ID:
              </span>
              <span className="font-mono font-medium text-foreground">
                {record["รหัสพนักงานผู้ขอ"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Position:
              </span>
              <span className="font-medium text-foreground">
                {record["ตำแหน่ง"] || "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Organization & Department */}
        <div className="p-4 rounded-md border border-border bg-muted/40 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tracking-tight">
            <Building className="w-3.5 h-3.5" />
            <span>Department & Organization</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground block">
                Company / Hospital:
              </span>
              <span className="font-medium text-foreground">
                {record["โรงพยาบาล"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Department:
              </span>
              <span className="font-medium text-foreground">
                {record["แผนก"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Request Type:
              </span>
              <span className="font-medium text-foreground">
                {record["ประเภทการขอ"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                Staff Type:
              </span>
              <span className="font-medium text-foreground">
                {record["สังกัด"] || "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Requested Services */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tracking-tight">
            <Shield className="w-3.5 h-3.5" />
            <span>Requested Access Rights</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {renderServiceItem(
              "Active Directory (Domain)",
              record["Domain Phyathai (AD)"],
            )}
            {renderServiceItem(
              "Corporate E-mail",
              record["E-mail (มีค่าใช้จ่าย)"],
            )}
            {renderServiceItem("External Web App", record["External Web App"])}
            {renderServiceItem("Internet Access", record["Internet"])}
            {renderServiceItem("VPN Access", record["VPN (เฉพาะรังสีแพทย์)"])}
          </div>
        </div>

        {/* Timestamps */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t border-border">
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>Created: {formatThaiDateTime(record.created_at)}</span>
          </div>
          {record.updated_at && (
            <div>Updated: {formatThaiDateTime(record.updated_at)}</div>
          )}
        </div>

        {/* Action footer */}
        <div className="flex items-center justify-between pt-3 border-t border-border">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>

          {record["Ref No"] && (
            <Link
              href={`/requests/${encodeURIComponent(record["Ref No"])}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-primary-foreground bg-primary hover:bg-ad-blue-hover rounded-md transition shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span>Open Full Detail & Script</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>
    </Modal>
  );
};
