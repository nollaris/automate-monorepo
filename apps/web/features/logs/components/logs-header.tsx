import React from "react";

export function LogsHeader() {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-base font-semibold tracking-tight sm:text-lg">
          Audit Logs
        </h1>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Immutable audit trails of authentication events, user updates, sync
          operations, and database activity
        </p>
      </div>
    </div>
  );
}
