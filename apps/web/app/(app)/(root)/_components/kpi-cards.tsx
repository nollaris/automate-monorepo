import React from "react";
import type { KpiStats } from "@/types";
import { Layers, CheckCircle2, Clock } from "lucide-react";

interface KpiCardsProps {
  stats: KpiStats;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ stats }) => {
  return (
    <div className="bg-card rounded-md border border-border px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
      <div className="flex items-center gap-2">
        <Layers className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-muted-foreground font-medium">Total requests</span>
        <span className="font-mono font-semibold text-foreground tabular-nums">
          {stats.total}
        </span>
      </div>

      <span className="hidden xs:inline-block h-3.5 w-px bg-border" aria-hidden="true" />

      <div className="flex items-center gap-2">
        <Clock className="w-3.5 h-3.5 text-pending" />
        <span className="text-pending font-medium">Needs action</span>
        <span className="font-mono font-semibold text-pending tabular-nums">
          {stats.pending}
        </span>
      </div>

      <span className="hidden xs:inline-block h-3.5 w-px bg-border" aria-hidden="true" />

      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-3.5 h-3.5 text-done" />
        <span className="text-done font-medium">Provisioned</span>
        <span className="font-mono font-semibold text-done tabular-nums">
          {stats.completed}
        </span>
      </div>
    </div>
  );
};
