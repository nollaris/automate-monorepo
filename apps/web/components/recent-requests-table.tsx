"use client";

import React from 'react';
import Link from 'next/link';
import type { RequestRecord } from '@/types';
import { Check, Clock, ArrowRight, FolderOpen } from 'lucide-react';

interface RecentRequestsTableProps {
  records: RequestRecord[];
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({ records }) => {
  const formatDate = (isoString?: string) => {
    if (!isoString) return '-';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('th-TH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return isoString;
    }
  };

  const renderServiceBadge = (value?: string) => {
    if (value === 'Y' || value === 'y') {
      return (
        <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 font-bold text-xs inline-flex items-center justify-center">
          <Check className="w-3 h-3" />
        </span>
      );
    } else {
      return <span className="text-slate-300 dark:text-slate-600 font-mono text-xs">-</span>;
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col w-full">
      {/* Header Toolbar */}
      <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center text-sm shadow-2xs shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">10 Latest Requests</h2>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">Sorted by most recent import timestamp (Access Audit Log)</p>
          </div>
          <span className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold px-2.5 py-0.5 rounded-full border border-slate-200/60 dark:border-slate-700 ml-1">
            {records.length}
          </span>
        </div>

        <Link
          href="/requests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline px-3 py-1.5 rounded-xl hover:bg-blue-50/60 dark:hover:bg-blue-950/40 transition cursor-pointer self-start sm:self-auto min-h-[36px]"
        >
          <span>View All Requests</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Empty State */}
      {records.length === 0 ? (
        <div className="px-6 py-12 text-center text-slate-400 dark:text-slate-500">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3 text-slate-400 dark:text-slate-500 text-lg">
            <FolderOpen className="w-6 h-6" />
          </div>
          <p className="font-semibold text-slate-600 dark:text-slate-300">No requests found in the system</p>
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
            Import PDF files in the Access Requests page to get started
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card Stack View (< 768px md:hidden) */}
          <div className="block md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {records.map((r, idx) => {
              const isCompleted = r.status === 'completed';
              return (
                <div
                  key={r['Ref No'] || idx}
                  className={`p-4 space-y-2.5 transition ${
                    isCompleted ? 'bg-emerald-50/15 dark:bg-emerald-950/10' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono font-bold text-xs text-slate-900 dark:text-slate-100 block truncate">
                        {r['Ref No']}
                      </span>
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-0.5 block truncate">
                        {r['ชื่อผู้ขอ (ภาษาไทย)'] || '-'}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isCompleted ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      ></span>
                      {isCompleted ? 'Completed' : 'Pending'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {r['ประเภทการขอ'] && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {r['ประเภทการขอ']}
                      </span>
                    )}
                    {r['Domain Phyathai (AD)']?.trim().toUpperCase() === 'Y' && (
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 font-semibold">
                        AD
                      </span>
                    )}
                    {r['E-mail (มีค่าใช้จ่าย)']?.trim().toUpperCase() === 'Y' && (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold">
                        Email
                      </span>
                    )}
                    {r['Internet']?.trim().toUpperCase() === 'Y' && (
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 font-semibold">
                        Internet
                      </span>
                    )}
                  </div>

                  <div className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center justify-between pt-1">
                    <span>Imported: {formatDate(r.created_at)}</span>
                    <Link
                      href={`/requests/${encodeURIComponent(r['Ref No'])}`}
                      className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                    >
                      View Details →
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (≥ 768px hidden md:block) */}
          <div className="hidden md:block overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[850px]">
              <thead>
                <tr className="bg-slate-50/75 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-semibold text-[11px] uppercase tracking-wider">
                  <th className="px-4 py-3 text-center w-12">#</th>
                  <th className="px-4 py-3">Ref No</th>
                  <th className="px-4 py-3">Request Type</th>
                  <th className="px-4 py-3">Requester (TH)</th>
                  <th className="px-3 py-3 text-center">AD</th>
                  <th className="px-3 py-3 text-center">Email</th>
                  <th className="px-3 py-3 text-center">Internet</th>
                  <th className="px-4 py-3 text-center">Created At</th>
                  <th className="px-4 py-3 text-center">Updated At</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((r, idx) => {
                  const isCompleted = r.status === 'completed';
                  return (
                    <tr
                      key={r['Ref No'] || idx}
                      className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition ${
                        isCompleted ? 'bg-emerald-50/20 dark:bg-emerald-950/10' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 text-center text-slate-400 dark:text-slate-500 font-mono text-xs">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-slate-100 font-mono text-xs whitespace-nowrap">
                        <Link
                          href={`/requests/${encodeURIComponent(r['Ref No'])}`}
                          className="hover:text-blue-600 dark:hover:text-blue-400 hover:underline"
                        >
                          {r['Ref No']}
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-medium">
                          {r['ประเภทการขอ'] || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap">
                        {r['ชื่อผู้ขอ (ภาษาไทย)'] || '-'}
                      </td>
                      <td className="px-3 py-3.5 text-center">{renderServiceBadge(r['Domain Phyathai (AD)'])}</td>
                      <td className="px-3 py-3.5 text-center">{renderServiceBadge(r['E-mail (มีค่าใช้จ่าย)'])}</td>
                      <td className="px-3 py-3.5 text-center">{renderServiceBadge(r['Internet'])}</td>
                      <td className="px-4 py-3.5 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {formatDate(r.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-center text-slate-500 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                        {formatDate(r.updated_at)}
                      </td>
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            isCompleted
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isCompleted ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          ></span>
                          {isCompleted ? 'Completed' : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

