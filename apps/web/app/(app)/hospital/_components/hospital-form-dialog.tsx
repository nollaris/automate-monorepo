"use client";

import React, { useEffect, useState } from "react";
import type {
  HospitalGroup,
  HospitalPayload,
  HospitalSite,
} from "@/lib/api/hospitals";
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
import { Switch } from "@repo/ui/components/switch";
import { PatternTagInput } from "./pattern-tag-input";

const GROUP_OPTIONS: { value: HospitalGroup; label: string }[] = [
  { value: "phyathai", label: "Phyathai" },
  { value: "paolo", label: "Paolo" },
  { value: "prasit", label: "Prasit" },
  { value: "other", label: "Other" },
];

const REGEX_META_RE = /[\^\$\.\*\+\?\[\]\(\)\|\\]/;

function validateRefPattern(pattern: string): string | null {
  if (REGEX_META_RE.test(pattern)) {
    try {
      new RegExp(pattern, "i");
    } catch (err) {
      return err instanceof Error
        ? `Invalid regex "${pattern}": ${err.message}`
        : `Invalid regex "${pattern}"`;
    }
  }
  return null;
}

interface HospitalFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hospital: HospitalSite | null;
  submitting: boolean;
  onSubmit: (payload: HospitalPayload) => Promise<void>;
}

export function HospitalFormDialog({
  open,
  onOpenChange,
  hospital,
  submitting,
  onSubmit,
}: HospitalFormDialogProps) {
  const isEditing = hospital !== null;

  const [code, setCode] = useState("");
  const [nameTh, setNameTh] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [group, setGroup] = useState<HospitalGroup>("phyathai");
  const [namePatterns, setNamePatterns] = useState<string[]>([]);
  const [refNoPatterns, setRefNoPatterns] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!open) return;
    setFormError("");
    if (hospital) {
      setCode(hospital.code);
      setNameTh(hospital.name_th);
      setNameEn(hospital.name_en ?? "");
      setGroup(hospital.hospital_group);
      setNamePatterns(hospital.name_patterns ?? []);
      setRefNoPatterns(hospital.ref_no_patterns ?? []);
      setIsActive(hospital.is_active);
    } else {
      setCode("");
      setNameTh("");
      setNameEn("");
      setGroup("phyathai");
      setNamePatterns([]);
      setRefNoPatterns([]);
      setIsActive(true);
    }
  }, [open, hospital]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanNameTh = nameTh.trim();

    if (!cleanCode) {
      setFormError("Hospital code is required.");
      return;
    }
    if (!cleanNameTh) {
      setFormError("Hospital Thai name is required.");
      return;
    }
    for (const pat of refNoPatterns) {
      const err = validateRefPattern(pat);
      if (err) {
        setFormError(err);
        return;
      }
    }

    setFormError("");
    try {
      await onSubmit({
        code: cleanCode,
        name_th: cleanNameTh,
        name_en: nameEn.trim() || null,
        hospital_group: group,
        name_patterns: namePatterns,
        ref_no_patterns: refNoPatterns,
        is_active: isActive,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save hospital site.",
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit hospital site" : "Add hospital site"}
          </DialogTitle>
          <DialogDescription>
            Configure the hospital name and document matching patterns used by
            PDF parsing and portal sync.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hospital-code">Site code *</Label>
              <Input
                id="hospital-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. PT2, PLK"
                className="font-mono uppercase"
                maxLength={32}
                disabled={submitting}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hospital-group">Hospital group *</Label>
              <Select
                value={group}
                onValueChange={(val) => setGroup(val as HospitalGroup)}
                disabled={submitting}
              >
                <SelectTrigger id="hospital-group" className="w-full">
                  <SelectValue>
                    {GROUP_OPTIONS.find((g) => g.value === group)?.label ??
                      group}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {GROUP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-name-th">Hospital name (Thai) *</Label>
            <Input
              id="hospital-name-th"
              value={nameTh}
              onChange={(e) => setNameTh(e.target.value)}
              placeholder="e.g. รพ. พญาไท 2"
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-name-en">Hospital name (English)</Label>
            <Input
              id="hospital-name-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g. Phyathai 2 Hospital"
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-name-patterns">
              Document name aliases
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Alternative labels appearing in PDF or portal forms (e.g.
              โรงพยาบาลพญาไท 2, Phyathai 2).
            </p>
            <PatternTagInput
              id="hospital-name-patterns"
              values={namePatterns}
              onChange={setNamePatterns}
              placeholder="Add alias and press Enter..."
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="hospital-ref-patterns">
              Document Ref No patterns / prefixes
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Prefix (e.g. <span className="font-mono">ITUPTP-</span>) or regex
              (e.g. <span className="font-mono">^ITUPT2-\d+</span>) matched when
              no hospital name label matches.
            </p>
            <PatternTagInput
              id="hospital-ref-patterns"
              values={refNoPatterns}
              onChange={setRefNoPatterns}
              placeholder="Add prefix or regex and press Enter..."
              mono
              disabled={submitting}
              validateItem={validateRefPattern}
            />
          </div>

          <div className="flex items-center justify-between rounded-md border px-3 py-2.5">
            <div className="space-y-0.5">
              <Label htmlFor="hospital-active" className="text-sm font-medium">
                Active site
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Inactive sites are skipped during automatic document matching.
              </p>
            </div>
            <Switch
              id="hospital-active"
              checked={isActive}
              onCheckedChange={setIsActive}
              disabled={submitting}
            />
          </div>

          {formError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? "Saving..."
                : isEditing
                  ? "Save changes"
                  : "Create hospital"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
