"use client";

import React from "react";
import { useAdScriptCatalog } from "@/hooks/use-ad-script-catalog";
import type { UrgentHospitalItem, UrgentRequestItem } from "@/lib/api/urgent";
import { LoadingButton } from "@/components/loading-button";
import { RefCheckAlert } from "./ref-check-alert";
import {
  deriveUrgentEmail,
  deriveUrgentUsername,
} from "./urgent-account-helpers";
import {
  resolveAccountScope,
  URGENT_ACCOUNT_OPTIONS,
  URGENT_REQ_TYPES,
} from "./urgent-detail-helpers";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Textarea } from "@repo/ui/components/textarea";
import { cn } from "@repo/ui/lib/utils";
import {
  Building2,
  Check,
  Copy,
  KeyRound,
  Pencil,
  User as UserIcon,
} from "lucide-react";

export interface UrgentEditFormState {
  requestId: string;
  reqType: string;
  nameTh: string;
  nameEn: string;
  employeeId: string;
  position: string;
  departmentAffil: string;
  division: string;
  department: string;
  provisionedUsername: string;
  provisionedEmail: string;
  isUsernameCustomized: boolean;
  isEmailCustomized: boolean;
  additionalInfo: string;
  hospitalIds: number[];
  accountCodes: string[];
}

interface UrgentInfoCardProps {
  item: UrgentRequestItem;
  urgentId: number;
  canEdit: boolean;
  isEditing: boolean;
  isSaving: boolean;
  form: UrgentEditFormState;
  hospitals: UrgentHospitalItem[];
  selectedHospitals: UrgentHospitalItem[];
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSubmitEdit: () => void;
  onFormChange: (patch: Partial<UrgentEditFormState>) => void;
}

function DetailField({
  label,
  value,
  mono = false,
  copyKey,
  copiedKey,
  onCopy,
  className,
}: {
  label: string;
  value?: string | null;
  mono?: boolean;
  copyKey?: string;
  copiedKey?: string | null;
  onCopy?: (text: string, key: string) => void;
  className?: string;
}) {
  const displayValue = value?.trim() || "";
  const isCopied = Boolean(copyKey && copiedKey === copyKey);

  return (
    <div className={cn("min-w-0 space-y-0.5", className)}>
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1.5 text-xs text-foreground">
        <span
          className={cn(
            "min-w-0 break-words",
            mono && "font-mono tabular-nums",
            !displayValue && "text-muted-foreground/70",
          )}
        >
          {displayValue || "-"}
        </span>
        {displayValue && copyKey && onCopy && (
          <button
            type="button"
            onClick={() => onCopy(displayValue, copyKey)}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title={`คัดลอก${label}`}
            aria-label={`คัดลอก${label}`}
          >
            {isCopied ? (
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="size-3" />
            )}
          </button>
        )}
      </dd>
    </div>
  );
}

export function UrgentInfoCard({
  item,
  urgentId,
  canEdit,
  isEditing,
  isSaving,
  form,
  hospitals,
  selectedHospitals,
  copiedKey,
  onCopy,
  onStartEdit,
  onCancelEdit,
  onSubmitEdit,
  onFormChange,
}: UrgentInfoCardProps) {
  const { data: adScriptCatalog } = useAdScriptCatalog();
  return (
    <Card>
      <CardHeader className="border-b border-border">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <UserIcon className="size-4 text-primary" />
          <span>ข้อมูลคำขอและผู้ขอ</span>
        </CardTitle>
        {canEdit && !isEditing && (
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={onStartEdit}
            >
              <Pencil data-icon="inline-start" />
              แก้ไขข้อมูล
            </Button>
          </CardAction>
        )}
      </CardHeader>

      <CardContent>
        {isEditing ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitEdit();
            }}
          >
            <p className="text-[11px] text-muted-foreground">
              <span className="font-semibold text-destructive">*</span>{" "}
              จำเป็นต้องกรอกอย่างน้อย 1 ช่อง (ชื่อภาษาไทย, ชื่อภาษาอังกฤษ
              หรือรหัสพนักงาน)
            </p>

            <div className="space-y-2">
              <div className="space-y-1.5 sm:max-w-sm">
                <Label htmlFor="urgent-edit-request-id" className="text-xs">
                  เลขที่คำขอ
                </Label>
                <Input
                  id="urgent-edit-request-id"
                  value={form.requestId}
                  onChange={(e) => onFormChange({ requestId: e.target.value })}
                  placeholder="เช่น ITUPTP-26-00499 (เว้นว่างได้)"
                  className="h-9 font-mono text-xs"
                />
              </div>
              <RefCheckAlert
                refNo={form.requestId}
                excludeUrgentId={urgentId}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-name-th" className="text-xs">
                  ชื่อ-นามสกุล (ไทย) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-edit-name-th"
                  value={form.nameTh}
                  onChange={(e) => onFormChange({ nameTh: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-name-en" className="text-xs">
                  ชื่อ-นามสกุล (อังกฤษ){" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-edit-name-en"
                  value={form.nameEn}
                  onChange={(e) => onFormChange({ nameEn: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-emp-id" className="text-xs">
                  รหัสพนักงาน <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="urgent-edit-emp-id"
                  value={form.employeeId}
                  onChange={(e) => onFormChange({ employeeId: e.target.value })}
                  className="h-9 font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">ประเภทคำขอ</Label>
                <Select
                  value={form.reqType}
                  onValueChange={(v) => v && onFormChange({ reqType: v })}
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue>{form.reqType}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {URGENT_REQ_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-position" className="text-xs">
                  ตำแหน่ง
                </Label>
                <Input
                  id="urgent-edit-position"
                  value={form.position}
                  onChange={(e) => onFormChange({ position: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-affil" className="text-xs">
                  สังกัด
                </Label>
                <Input
                  id="urgent-edit-affil"
                  value={form.departmentAffil}
                  onChange={(e) =>
                    onFormChange({ departmentAffil: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-division" className="text-xs">
                  ฝ่าย
                </Label>
                <Input
                  id="urgent-edit-division"
                  value={form.division}
                  onChange={(e) => onFormChange({ division: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="urgent-edit-department" className="text-xs">
                  แผนก
                </Label>
                <Input
                  id="urgent-edit-department"
                  value={form.department}
                  onChange={(e) => onFormChange({ department: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">โรงพยาบาล</Label>
              <div className="flex flex-wrap gap-1.5">
                {hospitals.map((h) => {
                  const active = form.hospitalIds.includes(h.id);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() =>
                        onFormChange({
                          hospitalIds: active
                            ? form.hospitalIds.filter((x) => x !== h.id)
                            : [...form.hospitalIds, h.id],
                        })
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:bg-muted",
                      )}
                    >
                      {h.code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">สิทธิ์ที่ขอ</Label>
              <div className="flex flex-wrap gap-1.5">
                {URGENT_ACCOUNT_OPTIONS.map((opt) => {
                  const active = form.accountCodes.includes(opt.code);
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() =>
                        onFormChange({
                          accountCodes: active
                            ? form.accountCodes.filter((x) => x !== opt.code)
                            : [...form.accountCodes, opt.code],
                        })
                      }
                      className={cn(
                        "rounded-md border px-2.5 py-1.5 text-xs transition-colors",
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-background text-muted-foreground hover:bg-muted",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="urgent-edit-info" className="text-xs">
                รายละเอียดเพิ่มเติม / หมายเหตุ
              </Label>
              <Textarea
                id="urgent-edit-info"
                value={form.additionalInfo}
                onChange={(e) =>
                  onFormChange({ additionalInfo: e.target.value })
                }
                rows={3}
                className="text-xs"
              />
            </div>

            <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <KeyRound className="size-3.5 text-primary" />
                ข้อมูลบัญชีที่สร้าง (ถ้ามี)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="urgent-edit-username" className="text-xs">
                      Username ที่สร้าง
                    </Label>
                    {form.isUsernameCustomized && (
                      <button
                        type="button"
                        onClick={() =>
                          onFormChange({
                            isUsernameCustomized: false,
                            provisionedUsername: deriveUrgentUsername(
                              form.nameEn,
                              form.employeeId,
                            ),
                          })
                        }
                        className="text-[11px] text-primary hover:underline"
                      >
                        สร้างอัตโนมัติ
                      </button>
                    )}
                  </div>
                  <Input
                    id="urgent-edit-username"
                    value={form.provisionedUsername}
                    onChange={(e) =>
                      onFormChange({
                        isUsernameCustomized: true,
                        provisionedUsername: e.target.value,
                      })
                    }
                    className="h-9 font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="urgent-edit-email" className="text-xs">
                      Email ที่สร้าง
                    </Label>
                    {form.isEmailCustomized && (
                      <button
                        type="button"
                        onClick={() =>
                          onFormChange({
                            isEmailCustomized: false,
                            provisionedEmail: deriveUrgentEmail({
                              username: form.provisionedUsername,
                              requestId: form.requestId,
                              hospitals: selectedHospitals,
                              catalog: adScriptCatalog,
                            }),
                          })
                        }
                        className="text-[11px] text-primary hover:underline"
                      >
                        สร้างอัตโนมัติ
                      </button>
                    )}
                  </div>
                  <Input
                    id="urgent-edit-email"
                    type="email"
                    value={form.provisionedEmail}
                    onChange={(e) =>
                      onFormChange({
                        isEmailCustomized: true,
                        provisionedEmail: e.target.value,
                      })
                    }
                    placeholder="เช่น somchai.j@phyathai.com"
                    className="h-9 font-mono text-xs"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                รหัสผ่านชั่วคราวจัดการได้ที่ส่วน
                &ldquo;บัญชีที่สร้างและรหัสผ่านชั่วคราว&rdquo; ด้านล่าง
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSaving}
                onClick={onCancelEdit}
              >
                ยกเลิก
              </Button>
              <LoadingButton type="submit" size="sm" isLoading={isSaving}>
                <span>บันทึกการแก้ไข</span>
              </LoadingButton>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <DetailField
                label="เลขที่คำขอ"
                value={item.request_id}
                mono
                copyKey="request_id"
                copiedKey={copiedKey}
                onCopy={onCopy}
              />
              <DetailField label="ประเภทคำขอ" value={item.req_type} />
              <DetailField
                label="รหัสพนักงาน"
                value={item.employee_id}
                mono
                copyKey="employee_id"
                copiedKey={copiedKey}
                onCopy={onCopy}
              />
              <DetailField
                label="ชื่อ-นามสกุล (ไทย)"
                value={item.name_th}
                className="sm:col-span-2 lg:col-span-1"
              />
              <DetailField
                label="ชื่อ-นามสกุล (อังกฤษ)"
                value={item.name_en}
                copyKey="name_en"
                copiedKey={copiedKey}
                onCopy={onCopy}
                className="sm:col-span-2 lg:col-span-2"
              />
              <DetailField label="ตำแหน่ง" value={item.position} />
              <DetailField label="สังกัด" value={item.department_affil} />
              <DetailField label="ฝ่าย" value={item.division} />
              <DetailField label="แผนก" value={item.department} />
            </dl>

            <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                  <Building2 className="size-3.5" />
                  โรงพยาบาล
                </p>
                {item.hospitals.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {item.hospitals.map((h) => (
                      <Badge
                        key={h.id}
                        variant="outline"
                        title={h.name_th || h.code}
                      >
                        <span className="font-mono font-semibold">
                          {h.code}
                        </span>
                        {h.name_th && (
                          <span className="font-normal text-muted-foreground">
                            {h.name_th}
                          </span>
                        )}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground/70">-</p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted-foreground">
                  สิทธิ์ที่ขอ
                </p>
                {item.accounts.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {item.accounts.map((acc) => {
                      const scope = resolveAccountScope(acc.code);
                      if (!scope) {
                        return (
                          <Badge
                            key={acc.code}
                            variant="outline"
                            title={acc.name_th || acc.code}
                          >
                            {acc.code}
                          </Badge>
                        );
                      }
                      const Icon = scope.Icon;
                      return (
                        <Badge
                          key={acc.code}
                          variant="outline"
                          title={acc.name_th || scope.title}
                          className={scope.badgeClass}
                        >
                          <Icon
                            data-icon="inline-start"
                            className={scope.iconClass}
                          />
                          {scope.detailLabel}
                        </Badge>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground/70">-</p>
                )}
              </div>
            </div>

            {item.additional_info?.trim() && (
              <div className="space-y-1.5 border-t border-border pt-4">
                <p className="text-[11px] font-medium text-muted-foreground">
                  รายละเอียดเพิ่มเติม / หมายเหตุ
                </p>
                <p className="whitespace-pre-wrap rounded-md bg-muted/40 px-3 py-2 text-xs leading-relaxed text-foreground">
                  {item.additional_info}
                </p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
