"use client";

import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  syncPatternService,
  type SyncPatternTestResult,
} from "@/lib/api/sync-patterns";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Spinner } from "@repo/ui/components/spinner";
import { CheckCircle2, FlaskConical, XCircle } from "lucide-react";
import {
  getPatternTypeLabel,
  PATTERN_TYPE_META,
} from "../_lib/sync-pattern-meta";

export function SyncPatternTester() {
  const [sample, setSample] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [result, setResult] = useState<SyncPatternTestResult | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const testMutation = useMutation({
    mutationFn: () =>
      syncPatternService.testPatterns({
        sample,
        pattern_type: filterType === "all" ? null : filterType,
      }),
    onSuccess: (data) => {
      setErrorMsg("");
      setResult(data);
    },
    onError: (err: unknown) => {
      setResult(null);
      setErrorMsg(
        err instanceof Error ? err.message : "ไม่สามารถทดสอบ pattern ได้",
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sample.trim()) return;
    testMutation.mutate();
  };

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <FlaskConical className="size-4 text-muted-foreground" />
          <span>ทดสอบการจับคู่ Pattern</span>
        </CardTitle>
        <CardDescription className="text-xs">
          กรอกชื่อหรือข้อความตัวอย่างเพื่อตรวจสอบว่า match กับ pattern ใดที่เปิดใช้งานอยู่ในฐานข้อมูล
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-4">
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="pattern-test-sample" className="text-xs">
              ข้อความตัวอย่าง
            </Label>
            <Input
              id="pattern-test-sample"
              value={sample}
              onChange={(e) => setSample(e.target.value)}
              placeholder="เช่น ITUPTP-26-00499 หรือ Domain Phyathai (AD)"
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5 sm:w-56">
            <Label htmlFor="pattern-test-type" className="text-xs">
              ประเภทที่จะทดสอบ
            </Label>
            <Select
              value={filterType}
              onValueChange={(v) => setFilterType(v ?? "all")}
            >
              <SelectTrigger id="pattern-test-type" className="w-full">
                <SelectValue>
                  {filterType === "all"
                    ? "ทุกประเภท"
                    : getPatternTypeLabel(filterType)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">ทุกประเภท</SelectItem>
                {PATTERN_TYPE_META.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            type="submit"
            size="sm"
            disabled={!sample.trim() || testMutation.isPending}
          >
            {testMutation.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <FlaskConical data-icon="inline-start" />
            )}
            <span>ทดสอบ</span>
          </Button>
        </form>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <XCircle className="mt-0.5 size-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {result && (
          <div className="space-y-2">
            {result.matched ? (
              <div className="space-y-2 rounded-md border border-emerald-500/25 bg-emerald-500/10 p-3">
                <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    ตรงกับ {result.matches.length} pattern (เรียงตามลำดับการประเมิน)
                  </span>
                </div>
                <div className="divide-y divide-emerald-500/15 rounded-md border border-emerald-500/20 bg-background/70">
                  {result.matches.map((m, idx) => (
                    <div
                      key={`${m.id}-${idx}`}
                      className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs"
                    >
                      <Badge variant="outline" className="font-mono text-[10px]">
                        #{m.sort_order}
                      </Badge>
                      <Badge variant="secondary" className="text-[10px]">
                        {getPatternTypeLabel(m.pattern_type)}
                      </Badge>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {m.match_mode}
                      </Badge>
                      <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                        {m.pattern_value}
                      </code>
                      <span className="text-muted-foreground">→</span>
                      <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        &quot;{m.matched_text}&quot;
                      </span>
                      {m.target_value && (
                        <Badge className="text-[10px]">{m.target_value}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <XCircle className="size-3.5 shrink-0" />
                <span>
                  ไม่ตรงกับ pattern ใดที่เปิดใช้งานสำหรับข้อความ &quot;{result.sample}&quot;
                </span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
