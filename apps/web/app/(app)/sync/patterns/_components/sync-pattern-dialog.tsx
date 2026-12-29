"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  syncPatternService,
  type SyncPatternItem,
  type SyncPatternMatchMode,
  type SyncPatternType,
} from "@/lib/api/sync-patterns";
import { syncPatternKeys } from "@/lib/query-keys";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Spinner } from "@repo/ui/components/spinner";
import { Switch } from "@repo/ui/components/switch";
import { Textarea } from "@repo/ui/components/textarea";
import { Save } from "lucide-react";
import {
  getPatternTypeMeta,
  INFRA_SYSTEM_TARGET_OPTIONS,
  MATCH_MODE_OPTIONS,
  PATTERN_TYPE_META,
  REQUEST_TYPE_TARGET_OPTIONS,
  STOP_WORD_SCOPE_OPTIONS,
} from "../_lib/sync-pattern-meta";

interface SyncPatternDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: SyncPatternItem | null;
}

export function SyncPatternDialog({
  open,
  onOpenChange,
  editing,
}: SyncPatternDialogProps) {
  const queryClient = useQueryClient();

  const [patternType, setPatternType] =
    useState<SyncPatternType>("ref_no_allow");
  const [patternValue, setPatternValue] = useState("");
  const [matchMode, setMatchMode] = useState<SyncPatternMatchMode>("prefix");
  const [targetValue, setTargetValue] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("10");
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setFormError("");
    if (editing) {
      setPatternType(editing.pattern_type);
      setPatternValue(editing.pattern_value);
      setMatchMode(editing.match_mode);
      setTargetValue(editing.target_value ?? "");
      setDescription(editing.description ?? "");
      setSortOrder(String(editing.sort_order ?? 0));
      setIsActive(Boolean(editing.is_active));
    } else {
      setPatternType("ref_no_allow");
      setPatternValue("");
      setMatchMode("prefix");
      setTargetValue("");
      setDescription("");
      setSortOrder("10");
      setIsActive(true);
    }
  }, [open, editing]);

  const typeMeta = getPatternTypeMeta(patternType);

  const handleTypeChange = (nextType: SyncPatternType) => {
    setPatternType(nextType);
    const meta = getPatternTypeMeta(nextType);
    if (!meta || meta.targetKind === "none") {
      setTargetValue("");
    } else if (meta.targetKind === "request_type") {
      setTargetValue(REQUEST_TYPE_TARGET_OPTIONS[0] ?? "");
    } else if (meta.targetKind === "infra_system") {
      setTargetValue(INFRA_SYSTEM_TARGET_OPTIONS[0] ?? "");
    } else if (meta.targetKind === "stop_word") {
      setTargetValue(STOP_WORD_SCOPE_OPTIONS[0]?.value ?? "general");
    } else {
      setTargetValue("");
    }
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const trimmedValue = patternValue.trim();
      if (!trimmedValue) {
        throw new Error("กรุณาระบุค่า pattern");
      }
      if (matchMode === "regex") {
        try {
          new RegExp(trimmedValue, "i");
        } catch (err) {
          throw new Error(
            err instanceof Error
              ? `รูปแบบ regex ไม่ถูกต้อง: ${err.message}`
              : "รูปแบบ regex ไม่ถูกต้อง",
          );
        }
      }
      const parsedOrder = Number.parseInt(sortOrder, 10);
      if (Number.isNaN(parsedOrder) || parsedOrder < 0) {
        throw new Error("ลำดับต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป");
      }

      const payload = {
        pattern_type: patternType,
        pattern_value: trimmedValue,
        match_mode: matchMode,
        target_value:
          typeMeta?.targetKind === "none" ? null : targetValue.trim() || null,
        description: description.trim() || null,
        sort_order: parsedOrder,
        is_active: isActive,
      };

      return editing
        ? syncPatternService.updatePattern(editing.id, payload)
        : syncPatternService.createPattern(payload);
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: syncPatternKeys.all });
      toast.success(
        editing
          ? `แก้ไขรูปแบบ "${saved.pattern_value}" แล้ว`
          : `เพิ่มรูปแบบ "${saved.pattern_value}" แล้ว`,
      );
      onOpenChange(false);
    },
    onError: (err: unknown) => {
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกข้อมูลได้",
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    saveMutation.mutate();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!saveMutation.isPending) onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? "แก้ไขรูปแบบการซิงก์" : "เพิ่มรูปแบบการซิงก์"}
          </DialogTitle>
          <DialogDescription>
            การแก้ไขจะมีผลในงานซิงก์รอบถัดไปทันทีโดยไม่ต้อง restart worker
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sp-type" className="text-xs">
              ประเภท Pattern
            </Label>
            <Select
              value={patternType}
              onValueChange={(val) => handleTypeChange(val as SyncPatternType)}
              disabled={saveMutation.isPending}
            >
              <SelectTrigger id="sp-type" className="w-full">
                <SelectValue>
                  {typeMeta?.label ?? patternType}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {PATTERN_TYPE_META.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label} ({item.value})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {typeMeta && (
              <p className="text-[11px] text-muted-foreground">
                {typeMeta.description}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sp-mode" className="text-xs">
                วิธี Match
              </Label>
              <Select
                value={matchMode}
                onValueChange={(val) =>
                  setMatchMode(val as SyncPatternMatchMode)
                }
                disabled={saveMutation.isPending}
              >
                <SelectTrigger id="sp-mode" className="w-full">
                  <SelectValue>
                    {MATCH_MODE_OPTIONS.find((m) => m.value === matchMode)
                      ?.label ?? matchMode}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {MATCH_MODE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sp-order" className="text-xs">
                ลำดับความสำคัญ (น้อย = ก่อน)
              </Label>
              <Input
                id="sp-order"
                type="number"
                min={0}
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                disabled={saveMutation.isPending}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sp-value" className="text-xs">
              ค่า Pattern
            </Label>
            <Input
              id="sp-value"
              value={patternValue}
              onChange={(e) => setPatternValue(e.target.value)}
              placeholder={
                matchMode === "regex"
                  ? "เช่น [A-Za-z]{3,8}-\\d{2}-\\d{4,8}"
                  : "เช่น ITU"
              }
              className="font-mono text-xs"
              disabled={saveMutation.isPending}
            />
          </div>

          {typeMeta && typeMeta.targetKind !== "none" && (
            <div className="space-y-1.5">
              <Label htmlFor="sp-target" className="text-xs">
                {typeMeta.targetLabel ?? "ค่าปลายทาง"}
              </Label>
              {typeMeta.targetKind === "request_type" ? (
                <Select
                  value={targetValue}
                  onValueChange={(v) => setTargetValue(v ?? "")}
                  disabled={saveMutation.isPending}
                >
                  <SelectTrigger id="sp-target" className="w-full">
                    <SelectValue>{targetValue || "เลือกประเภทคำขอ"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {REQUEST_TYPE_TARGET_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : typeMeta.targetKind === "infra_system" ? (
                <Select
                  value={targetValue}
                  onValueChange={(v) => setTargetValue(v ?? "")}
                  disabled={saveMutation.isPending}
                >
                  <SelectTrigger id="sp-target" className="w-full">
                    <SelectValue>{targetValue || "เลือกระบบ INFRA"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {INFRA_SYSTEM_TARGET_OPTIONS.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : typeMeta.targetKind === "stop_word" ? (
                <Select
                  value={targetValue}
                  onValueChange={(v) => setTargetValue(v ?? "")}
                  disabled={saveMutation.isPending}
                >
                  <SelectTrigger id="sp-target" className="w-full">
                    <SelectValue>
                      {STOP_WORD_SCOPE_OPTIONS.find(
                        (s) => s.value === targetValue,
                      )?.label ?? targetValue}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {STOP_WORD_SCOPE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id="sp-target"
                  value={targetValue}
                  onChange={(e) => setTargetValue(e.target.value)}
                  placeholder="เช่น PPG"
                  className="font-mono text-xs"
                  disabled={saveMutation.isPending}
                />
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="sp-desc" className="text-xs">
              คำอธิบาย (ไม่บังคับ)
            </Label>
            <Textarea
              id="sp-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="อธิบายการใช้งาน pattern นี้"
              className="text-xs"
              disabled={saveMutation.isPending}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-md border border-border bg-muted/30 px-3 py-2.5">
            <div className="space-y-0.5">
              <Label htmlFor="sp-active" className="text-xs font-medium">
                เปิดใช้งาน
              </Label>
              <p className="text-[11px] text-muted-foreground">
                ปิดใช้งานชั่วคราวโดยไม่ต้องลบออกจากฐานข้อมูล
              </p>
            </div>
            <Switch
              id="sp-active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={saveMutation.isPending}
            />
          </div>

          {formError && (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={saveMutation.isPending}
            >
              ยกเลิก
            </Button>
            <Button type="submit" size="sm" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Save data-icon="inline-start" />
              )}
              <span>บันทึก</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
