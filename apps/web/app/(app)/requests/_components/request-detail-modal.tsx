"use client";

import React from "react";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import type { RequestRecord } from "@/types";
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
      <div className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
        <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
          {label}
        </span>
        {isYes ? (
          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <Check className="w-3.5 h-3.5" />
            <span>Requested</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500 text-xs font-medium">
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
          <span className="font-mono text-blue-600 dark:text-blue-400">
            {record["Ref No"]}
          </span>
          <span
            className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
              isCompleted
                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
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
        <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <User className="w-3.5 h-3.5" />
            <span>Requester Profile</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Name (Thai):
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["ชื่อผู้ขอ (ภาษาไทย)"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Name (English):
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["ชื่อผู้ขอ (ภาษาอังกฤษ)"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Employee ID:
              </span>
              <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                {record["รหัสพนักงานผู้ขอ"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Position:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["ตำแหน่ง"] || "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Organization & Department */}
        <div className="p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <Building className="w-3.5 h-3.5" />
            <span>Department & Organization</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Company / Hospital:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["โรงพยาบาล"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Department:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["แผนก"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Request Type:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["ประเภทการขอ"] || "-"}
              </span>
            </div>
            <div>
              <span className="text-slate-400 dark:text-slate-500 block">
                Staff Type:
              </span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {record["สังกัด"] || "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Requested Services */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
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
        <div className="flex items-center gap-4 text-2xs sm:text-xs text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>Created: {record.created_at || "-"}</span>
          </div>
          {record.updated_at && <div>Updated: {record.updated_at}</div>}
        </div>

        {/* Action footer */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>

          {record["Ref No"] && (
            <Link
              href={`/requests/${encodeURIComponent(record["Ref No"])}`}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-xl transition shadow-xs"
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
