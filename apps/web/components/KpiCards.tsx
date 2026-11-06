import React from 'react';
import type { KpiStats } from '@/types';
import {
  ClipboardList,
  TrendingUp,
  CheckCircle2,
  Check,
  Clock,
  Hourglass,
  Network,
  Terminal
} from 'lucide-react';

interface KpiCardsProps {
  stats: KpiStats;
}

export const KpiCards: React.FC<KpiCardsProps> = ({ stats }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
      {/* Card 1: Royal Blue (Total Access Requests) */}
      <div className="bg-blue-50/70 dark:bg-blue-950/20 rounded-2xl p-5 border border-blue-100 dark:border-blue-900/40 shadow-2xs flex items-center gap-4 transition hover:shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-500/20 shrink-0">
          <ClipboardList className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Total Access Requests</span>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">{stats.total}</div>
          <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 mt-0.5">
            <TrendingUp className="w-3 h-3" /> All IAM requests registered
          </span>
        </div>
      </div>

      {/* Card 2: Emerald Green (Completed / Provisioned) */}
      <div className="bg-[#f0fdf4] dark:bg-emerald-950/20 rounded-2xl p-5 border border-[#d3f5e2] dark:border-emerald-900/40 shadow-2xs flex items-center gap-4 transition hover:shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shadow-emerald-500/20 shrink-0">
          <CheckCircle2 className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Approved & Provisioned</span>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">{stats.completed}</div>
          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
            <Check className="w-3 h-3" /> Completed operations
          </span>
        </div>
      </div>

      {/* Card 3: Sky / Cyan (Pending Review) */}
      <div className="bg-[#f0f9ff] dark:bg-sky-950/20 rounded-2xl p-5 border border-[#d9f0fe] dark:border-sky-900/40 shadow-2xs flex items-center gap-4 transition hover:shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-[#0284c7] text-white flex items-center justify-center shadow-sm shadow-sky-500/20 shrink-0">
          <Clock className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Pending Review</span>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">{stats.pending}</div>
          <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1 mt-0.5">
            <Hourglass className="w-3 h-3" /> Awaiting IAM admin action
          </span>
        </div>
      </div>

      {/* Card 4: Amber / Yellow (AD / Directory Sync) */}
      <div className="bg-[#fefce8] dark:bg-amber-950/20 rounded-2xl p-5 border border-[#fef08a] dark:border-amber-900/40 shadow-2xs flex items-center gap-4 transition hover:shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/20 shrink-0">
          <Network className="w-6 h-6" />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Active Directory & SSO</span>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-0.5">{stats.adCount}</div>
          <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
            <Terminal className="w-3 h-3" /> Ready for provisioning script
          </span>
        </div>
      </div>
    </div>
  );
};

