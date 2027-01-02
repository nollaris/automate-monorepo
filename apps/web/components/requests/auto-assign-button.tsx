"use client";

import React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { requestService } from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
import { UserCheck } from "lucide-react";

export function AutoAssignButton() {
  const queryClient = useQueryClient();

  const autoAssignMutation = useMutation({
    mutationFn: () => requestService.autoAssignUnassigned(),
    onSuccess: (res) => {
      toast.success(
        res.message ||
          `มอบหมายคำขอที่ยังไม่มีผู้รับผิดชอบแล้ว ${res.assigned_requests} รายการ`,
      );
      queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
      queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
    },
    onError: (err: unknown) => {
      toast.error(
        err instanceof Error ? err.message : "มอบหมายอัตโนมัติไม่สำเร็จ",
      );
    },
  });

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={autoAssignMutation.isPending}
      onClick={() => autoAssignMutation.mutate()}
      title="มอบหมายคำขอที่ยังไม่มีผู้รับผิดชอบตามโรงพยาบาลอัตโนมัติ"
    >
      {autoAssignMutation.isPending ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <UserCheck data-icon="inline-start" />
      )}
      <span>
        {autoAssignMutation.isPending
          ? "กำลังมอบหมาย..."
          : "มอบหมายอัตโนมัติ"}
      </span>
    </Button>
  );
}
