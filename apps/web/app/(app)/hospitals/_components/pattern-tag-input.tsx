"use client";

import React, { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Plus, X } from "lucide-react";
import { getRefPatternRuleType } from "../_lib/hospital-patterns";

interface PatternTagInputProps {
  id: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  mono?: boolean;
  showRuleType?: boolean;
  disabled?: boolean;
  validateItem?: (value: string) => string | null;
}

export function PatternTagInput({
  id,
  values,
  onChange,
  placeholder,
  mono = false,
  showRuleType = false,
  disabled = false,
  validateItem,
}: PatternTagInputProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const addValues = (raw: string) => {
    const tokens = raw
      .split(/[\n,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    const existing = new Set(values.map((v) => v.toLowerCase()));
    const additions: string[] = [];

    for (const token of tokens) {
      if (validateItem) {
        const msg = validateItem(token);
        if (msg) {
          setError(msg);
          return;
        }
      }
      const key = token.toLowerCase();
      if (!existing.has(key)) {
        existing.add(key);
        additions.push(token);
      }
    }

    setError("");
    if (additions.length > 0) {
      onChange([...values, ...additions]);
    }
    setDraft("");
  };

  const removeValue = (target: string) => {
    onChange(values.filter((v) => v !== target));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addValues(draft);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (pasted.includes("\n") || pasted.includes(",")) {
      e.preventDefault();
      addValues(pasted);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          id={id}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (error) setError("");
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder}
          disabled={disabled}
          className={mono ? "font-mono text-xs" : undefined}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || draft.trim() === ""}
          onClick={() => addValues(draft)}
          className="shrink-0"
        >
          <Plus data-icon="inline-start" />
          เพิ่ม
        </Button>
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {values.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 rounded-md border bg-muted/30 p-2">
          {values.map((val) => {
            const ruleType = showRuleType ? getRefPatternRuleType(val) : null;
            return (
              <Badge
                key={val}
                variant="secondary"
                className={mono ? "gap-1.5 pr-1 font-mono" : "gap-1.5 pr-1"}
              >
                {ruleType && (
                  <span
                    className={
                      ruleType === "regex"
                        ? "rounded px-1 py-0 text-[10px] font-sans font-medium bg-status-pending-soft text-status-pending border border-status-pending-border"
                        : "rounded px-1 py-0 text-[10px] font-sans font-medium bg-status-active-soft text-status-active border border-status-active-border"
                    }
                  >
                    {ruleType === "regex" ? "Regex" : "คำนำหน้า"}
                  </span>
                )}
                <span>{val}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeValue(val)}
                  aria-label={`ลบ ${val}`}
                  className="rounded-sm p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none"
                >
                  <X className="size-3" />
                </button>
              </Badge>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          ยังไม่ได้ตั้งค่ารูปแบบ กด Enter หรือวางค่าที่คั่นด้วยเครื่องหมายจุลภาค
          (,)
        </p>
      )}
    </div>
  );
}
