"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@repo/ui/components/button";
import { RefreshCw } from "lucide-react";

export function DashboardRetryButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => {
        startTransition(() => {
          router.refresh();
        });
      }}
      className="mt-3 min-h-10 gap-1.5"
    >
      <RefreshCw
        className={isPending ? "size-3.5 animate-spin" : "size-3.5"}
        aria-hidden="true"
      />
      {isPending ? "กำลังลองใหม่..." : "ลองใหม่"}
    </Button>
  );
}
