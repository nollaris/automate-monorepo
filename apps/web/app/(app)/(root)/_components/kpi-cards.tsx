import React from 'react';
import type { KpiStats } from '@/types';
import { Layers, CheckCircle2, Clock, Server } from 'lucide-react';

interface KpiCardsProps {
  stats: KpiStats;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ stats }) => {
  return (
    <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] px-4 py-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-[#e2e2dc] dark:divide-[#283244]">
        {/* Total in Desk */}
        <div className="pt-2 sm:pt-0 sm:px-3 first:px-0">
          <div className="flex items-center gap-1.5 text-xs text-[#667085] dark:text-[#94a3b8] font-medium">
            <Layers className="w-3.5 h-3.5" />
            <span>Total Requests</span>
          </div>
          <div className="text-xl sm:text-2xl font-semibold font-mono text-[#1d2330] dark:text-[#f3f4f6] mt-1">
            {stats.total}
          </div>
        </div>

        {/* Needs Action / Pending */}
        <div className="pt-2 sm:pt-0 sm:px-4">
          <div className="flex items-center gap-1.5 text-xs text-[#d98a00] font-medium">
            <Clock className="w-3.5 h-3.5" />
            <span>Needs Action</span>
          </div>
          <div className="text-xl sm:text-2xl font-semibold font-mono text-[#d98a00] mt-1">
            {stats.pending}
          </div>
        </div>

        {/* Provisioned */}
        <div className="pt-2 sm:pt-0 sm:px-4">
          <div className="flex items-center gap-1.5 text-xs text-[#1f8f5f] font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Provisioned</span>
          </div>
          <div className="text-xl sm:text-2xl font-semibold font-mono text-[#1f8f5f] mt-1">
            {stats.completed}
          </div>
        </div>

        {/* AD Required */}
        <div className="pt-2 sm:pt-0 sm:px-4">
          <div className="flex items-center gap-1.5 text-xs text-[#2f5bea] font-medium">
            <Server className="w-3.5 h-3.5" />
            <span>AD Domain Scope</span>
          </div>
          <div className="text-xl sm:text-2xl font-semibold font-mono text-[#2f5bea] dark:text-[#7ba1ff] mt-1">
            {stats.adCount}
          </div>
        </div>
      </div>
    </div>
  );
};
