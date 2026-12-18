"use client";

import React, { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RequestHospitalFilterOption } from "@/lib/api/requests";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Layers, RefreshCw } from "lucide-react";

interface DashboardControlsProps {
  hospital: string;
  hospitalOptions: RequestHospitalFilterOption[];
}

export function DashboardControls({
  hospital,
  hospitalOptions,
}: DashboardControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleHospitalChange = (val: string | null) => {
    if (!val) return;
    const nextUrl =
      val === "all" ? "/" : `/?hospital=${encodeURIComponent(val)}`;
    startTransition(() => {
      router.replace(nextUrl);
    });
  };

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {hospitalOptions.length > 0 && (
        <Select value={hospital} onValueChange={handleHospitalChange}>
          <SelectTrigger
            aria-label="Filter dashboard by hospital"
            className="h-8 w-52 text-xs"
          >
            <SelectValue>
              {hospital === "all"
                ? "All hospitals"
                : hospitalOptions.find((h) => h.code === hospital)?.name_th ||
                  hospital}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All hospitals</SelectItem>
            {hospitalOptions.map((h) => (
              <SelectItem key={h.code} value={h.code}>
                {h.code} — {h.name_th}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleRefresh}
        disabled={isPending}
      >
        <RefreshCw
          data-icon="inline-start"
          className={cn(isPending && "animate-spin")}
        />
        <span>Refresh</span>
      </Button>

      <Button
        variant="default"
        size="sm"
        nativeButton={false}
        render={<Link href="/requests" />}
      >
        <Layers data-icon="inline-start" />
        <span>Requests queue</span>
      </Button>
    </div>
  );
}
