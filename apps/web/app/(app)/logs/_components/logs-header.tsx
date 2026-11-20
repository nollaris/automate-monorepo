import React from "react";

interface LogsHeaderProps {
  totalLogs: number;
}

export function LogsHeader({ totalLogs }: LogsHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
            Audit Logs
          </h1>
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
            {totalLogs.toLocaleString()} events
          </span>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Immutable audit trails of authentication events, user updates, sync
          operations, and database activity
        </p>
      </div>
    </div>
  );
}
