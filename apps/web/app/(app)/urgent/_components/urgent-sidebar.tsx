"use client";

import React, { useRef } from "react";
import { urgentService, type UrgentRequestItem } from "@/lib/api/urgent";
import { formatThaiDateTime } from "@/lib/date";
import { StatusBadge } from "@/components/status-badge";
import { formatFileSize, URGENT_STATUS_META } from "./urgent-detail-helpers";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Clock, Download, Eye, FileText, Upload, Users } from "lucide-react";

interface UrgentSidebarProps {
  item: UrgentRequestItem;
  canEdit: boolean;
  isUploadingPdf: boolean;
  onUploadPdf: (file: File) => void;
}

function MetaRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-foreground">{children}</dd>
    </div>
  );
}

export function UrgentSidebar({
  item,
  canEdit,
  isUploadingPdf,
  onUploadPdf,
}: UrgentSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusMeta = URGENT_STATUS_META[item.status];

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <Clock className="size-4 text-primary" />
            <span>ภาพรวมงาน</span>
          </h2>
        </div>
        <div className="p-5">
          <dl className="divide-y divide-border/70">
            <MetaRow label="สถานะงาน">
              <StatusBadge
                status={item.status}
                size="xs"
                label={statusMeta.label}
              />
            </MetaRow>

            <MetaRow label="ผู้รับผิดชอบ">
              {item.assignees.length > 0 ? (
                <div className="flex flex-wrap justify-end gap-1">
                  {item.assignees.map((asg) => (
                    <Badge
                      key={asg.id}
                      variant="outline"
                      className="text-[11px]"
                      title={asg.full_name || asg.username}
                    >
                      <Users className="size-3 text-muted-foreground" />@
                      {asg.username}
                    </Badge>
                  ))}
                </div>
              ) : (
                <span className="text-muted-foreground/75">ยังไม่มอบหมาย</span>
              )}
            </MetaRow>

            <MetaRow label="วันที่สร้าง">
              <span className="font-mono text-[11px] tabular-nums">
                {formatThaiDateTime(item.created_at)}
              </span>
            </MetaRow>

            <MetaRow label="อัปเดตล่าสุด">
              <span className="font-mono text-[11px] tabular-nums">
                {formatThaiDateTime(item.updated_at)}
              </span>
            </MetaRow>

            {item.matched_at && (
              <MetaRow label="วันที่จับคู่">
                <span className="font-mono text-[11px] tabular-nums">
                  {formatThaiDateTime(item.matched_at)}
                </span>
              </MetaRow>
            )}

            {item.completed_at && (
              <MetaRow label="วันที่ปิดงาน">
                <span className="font-mono text-[11px] tabular-nums text-status-done">
                  {formatThaiDateTime(item.completed_at)}
                </span>
              </MetaRow>
            )}
          </dl>
        </div>
      </section>

      <section className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card">
        <div className="border-b border-border px-5 py-3.5">
          <h2 className="flex items-center gap-2 font-heading text-sm font-semibold text-foreground">
            <FileText className="size-4 text-primary" />
            <span>ไฟล์ PDF แนบ</span>
          </h2>
        </div>
        <div className="space-y-3 p-5">
          {item.has_pdf ? (
            <div className="space-y-3 rounded-[var(--radius-panel)] border border-border bg-muted/25 p-3 text-xs">
              <div className="min-w-0 space-y-0.5">
                <p
                  className="truncate font-medium text-foreground"
                  title={item.pdf_original_name || "เอกสาร.pdf"}
                >
                  {item.pdf_original_name || "เอกสาร.pdf"}
                </p>
                <p className="flex flex-wrap gap-x-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                  <span>{formatFileSize(item.pdf_size_bytes)}</span>
                  <span>{formatThaiDateTime(item.pdf_uploaded_at)}</span>
                </p>
              </div>
              {canEdit && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    size="xs"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <a
                        href={urgentService.getPdfUrl(item.id, "inline")}
                        target="_blank"
                        rel="noreferrer"
                      />
                    }
                  >
                    <Eye data-icon="inline-start" />
                    เปิดดู
                  </Button>
                  <Button
                    size="xs"
                    variant="outline"
                    nativeButton={false}
                    render={
                      <a
                        href={urgentService.getPdfUrl(item.id, "attachment")}
                      />
                    }
                  >
                    <Download data-icon="inline-start" />
                    ดาวน์โหลด
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-[var(--radius-panel)] border border-dashed border-border bg-muted/15 px-3 py-4 text-center text-xs text-muted-foreground">
              ยังไม่มีไฟล์ PDF แนบ
            </div>
          )}

          {canEdit && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadPdf(f);
                  e.target.value = "";
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                className="w-full"
                disabled={isUploadingPdf}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload data-icon="inline-start" />
                {item.has_pdf ? "อัปโหลดไฟล์ PDF ใหม่" : "อัปโหลดไฟล์ PDF"}
              </Button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
