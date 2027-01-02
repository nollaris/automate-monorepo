"use client";

import React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { urgentService } from "@/lib/api/urgent";
import { requestKeys, urgentKeys } from "@/lib/query-keys";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { RefreshCw } from "lucide-react";

export function RunMatchButton() {
  const queryClient = useQueryClient();

  const runMatchMutation = useMutation({
    mutationFn: () => urgentService.runMatching(),
    onSuccess: (res) => {
      toast.success(
        `ตรวจจับคู่แล้ว ${res.checked} รายการ (จับคู่อัตโนมัติ ${res.auto_matched}, รอตรวจสอบ ${res.needs_review})`,
      );
      queryClient.invalidateQueries({ queryKey: urgentKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "รันจับคู่ไม่สำเร็จ");
    },
  });

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={runMatchMutation.isPending}
      onClick={() => runMatchMutation.mutate()}
    >
      {runMatchMutation.isPending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <RefreshCw data-icon="inline-start" />
      )}
      <span>รันจับคู่</span>
    </Button>
  );
}
