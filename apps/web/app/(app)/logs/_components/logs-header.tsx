import React from "react";

interface LogsHeaderProps {
  totalLogs: number;
}

export function LogsHeader({ totalLogs }: LogsHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-base sm:text-lg font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
            Audit Logs
          </h1>
        </div>
        <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
          Immutable audit trails of authentication events, user updates, sync
          operations, and database activity
        </p>
      </div>
    </div>
  );
}
