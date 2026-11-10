import React from "react";

interface LogsHeaderProps {
  totalLogs: number;
}

export function LogsHeader({ totalLogs }: LogsHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Audit Logs
          </h1>
          <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
            {totalLogs.toLocaleString()} Events
          </span>
        </div>
        <p className="text-xs sm:text-sm text-slate-400 dark:text-slate-500 mt-1">
          Real-time immutable audit trail of authentication events, user management, sync jobs, and database actions.
        </p>
      </div>
    </div>
  );
}
