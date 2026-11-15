"use client";

import React from "react";
import Link from "next/link";
import type { RequestRecord } from "@/types";
import { ArrowRight, Inbox, Mail, Server, Globe } from "lucide-react";

interface RecentRequestsTableProps {
  records: RequestRecord[];
}

export const RecentRequestsTable: React.FC<RecentRequestsTableProps> = ({
  records,
}) => {
  const formatDate = (isoString?: string) => {
    if (!isoString) return "-";
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString("th-TH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] overflow-hidden flex flex-col w-full shadow-xs">
      {/* Table Toolbar */}
      <div className="px-4 py-3 border-b border-[#e2e2dc] dark:border-[#283244] flex items-center justify-between gap-3 bg-[#f6f6f3]/60 dark:bg-[#11151c]/60">
        <div className="flex items-center gap-2">
          <h2 className="text-xs sm:text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
            Recent Provisioning Queue
          </h2>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8] font-medium">
            {records.length} items
          </span>
        </div>

        <Link
          href="/requests"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#2f5bea] hover:underline"
        >
          <span>Open full queue</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Empty State */}
      {records.length === 0 ? (
        <div className="px-6 py-12 text-center text-[#667085] dark:text-[#94a3b8]">
          <div className="w-8 h-8 rounded-md bg-[#eeeee9] dark:bg-[#202735] flex items-center justify-center mx-auto mb-2 text-[#667085]">
            <Inbox className="w-4 h-4" />
          </div>
          <p className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
            Queue is clear
          </p>
          <p className="text-[11px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Import requests or sync to ingest new provisioning tasks.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#f6f6f3]/80 dark:bg-[#11151c]/80 border-b border-[#e2e2dc] dark:border-[#283244] text-[#667085] dark:text-[#94a3b8] font-medium">
                <th className="px-3.5 py-2.5 whitespace-nowrap">Reference</th>
                <th className="px-3.5 py-2.5 whitespace-nowrap">Requester</th>
                <th className="px-3.5 py-2.5 whitespace-nowrap">Scope</th>
                <th className="px-3 py-2.5 text-center whitespace-nowrap">
                  Status
                </th>
                <th className="px-3.5 py-2.5 whitespace-nowrap">Logged At</th>
                <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e2dc]/70 dark:divide-[#283244]/70">
              {records.map((r, idx) => {
                const isCompleted = r.status === "completed";
                const hasAd =
                  r["Domain Phyathai (AD)"]?.trim().toUpperCase() === "Y";
                const hasEmail =
                  r["E-mail (มีค่าใช้จ่าย)"]?.trim().toUpperCase() === "Y";
                const hasInternet = r["Internet"]?.trim().toUpperCase() === "Y";

                return (
                  <tr
                    key={r["Ref No"] || idx}
                    className={`hover:bg-[#f6f6f3]/60 dark:hover:bg-[#202735]/40 transition-colors ${
                      isCompleted
                        ? "status-indicator-completed"
                        : "status-indicator-pending"
                    }`}
                  >
                    <td className="px-3.5 py-2.5 font-mono font-medium text-[#1d2330] dark:text-[#f3f4f6] whitespace-nowrap">
                      <Link
                        href={`/requests/${encodeURIComponent(r["Ref No"])}/view`}
                        className="hover:text-[#2f5bea] hover:underline"
                      >
                        {r["Ref No"]}
                      </Link>
                    </td>
                    <td className="px-3.5 py-2.5 text-[#1d2330] dark:text-[#f3f4f6] font-medium whitespace-nowrap">
                      {r["ชื่อผู้ขอ (ภาษาไทย)"] ||
                        r["ชื่อผู้ขอ (ภาษาอังกฤษ)"] ||
                        "-"}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {hasAd && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff] border border-[#2f5bea]/20"
                            title="Active Directory Account"
                          >
                            <Server className="w-2.5 h-2.5" />
                            AD
                          </span>
                        )}
                        {hasEmail && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#f5f0fc] dark:bg-[#261f3d] text-[#7a4fd6] dark:text-[#aa8bf5] border border-[#7a4fd6]/20"
                            title="Exchange Mailbox"
                          >
                            <Mail className="w-2.5 h-2.5" />
                            Mail
                          </span>
                        )}
                        {hasInternet && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#eeeee9] dark:bg-[#202735] text-[#667085] dark:text-[#94a3b8]"
                            title="Internet Access"
                          >
                            <Globe className="w-2.5 h-2.5" />
                            Net
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isCompleted ? "bg-[#1f8f5f]" : "bg-[#d98a00]"
                          }`}
                        />
                        <span
                          className={
                            isCompleted ? "text-[#1f8f5f]" : "text-[#d98a00]"
                          }
                        >
                          {isCompleted ? "Provisioned" : "Pending"}
                        </span>
                      </span>
                      {isCompleted && r.completed_by_username && (
                        <div className="font-mono text-[10px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
                          by {r.completed_by_username}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#667085] dark:text-[#94a3b8] whitespace-nowrap">
                      {formatDate(r.created_at)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <Link
                        href={`/requests/${encodeURIComponent(r["Ref No"])}/view`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-[#eeeee9] hover:bg-[#e4e4dd] dark:bg-[#202735] dark:hover:bg-[#283244] text-[#1d2330] dark:text-[#f3f4f6] transition"
                      >
                        <span>{isCompleted ? "View" : "Provision"}</span>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
