"use client";

import React, { useState, useMemo, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/auth-context";
import { auditService, type AuditLog } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { formatThaiDateTime } from "@/lib/date";
import { StatusAlert } from "@/components/status-alert";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@repo/ui/components/empty";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { LogsHeader } from "./logs-header";
import { getLogColumns, LOG_COLUMN_LABELS } from "./columns";
import {
  Check,
  Copy,
  Logs,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";

export function LogsDataTable() {
  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const [search, setSearch] = useState("");
  const [selectedAction, setSelectedAction] = useState("");

  const debouncedSearch = useDebouncedValue(search, 300);

  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [copied, setCopied] = useState(false);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      action: selectedAction || undefined,
    }),
    [page, limit, debouncedSearch, selectedAction],
  );

  const { data, isLoading, isFetching, isError, error } = useQuery({
    queryKey: logKeys.list(queryParams),
    queryFn: ({ signal }) => auditService.getLogs(queryParams, signal),
    enabled: canViewLogs,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchInterval: false,
  });

  const logs = data?.logs ?? [];
  const totalPages = data?.meta?.total_pages ?? 1;
  const totalLogs = data?.meta?.total ?? 0;
  const loading = isLoading;

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages || newPage === page || isFetching)
      return;
    setPage(newPage);
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  };

  const handleResetFilters = () => {
    setSearch("");
    setSelectedAction("");
    setPage(1);
  };

  const serializeDetails = (
    val: string | Record<string, unknown> | null,
  ): string => {
    if (!val) return "";
    if (typeof val === "object") {
      return JSON.stringify(val, null, 2);
    }
    return val;
  };

  const handleCopyDetails = (val: string | Record<string, unknown> | null) => {
    const text = serializeDetails(val);
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatJson = (val: string | Record<string, unknown> | null) => {
    if (!val) return "";
    if (typeof val === "object") {
      return JSON.stringify(val, null, 2);
    }
    try {
      const parsed = JSON.parse(val);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return val;
    }
  };

  const columns = useMemo(
    () => getLogColumns({ onSelectLog: setSelectedLog }),
    [],
  );

  const hasActiveFilters = Boolean(search || selectedAction);

  if (!canViewLogs) {
    return (
      <Card className="mx-auto my-12 max-w-md">
        <CardContent>
          <Empty className="py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
              <EmptyTitle>Access restricted</EmptyTitle>
              <EmptyDescription>
                Audit logs are strictly restricted to administrators and audit
                roles.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-4">
      <LogsHeader />

      {isError && (
        <StatusAlert
          tone="error"
          message={
            error instanceof Error ? error.message : "Failed to load audit logs"
          }
        />
      )}

      <div ref={tableContainerRef}>
        <DataTable
          columns={columns}
          data={logs}
          getRowId={(log) => String(log.id)}
          features={{ enableSorting: false, enableHiding: true }}
          isLoading={loading}
          loadingRows={6}
          toolbar={(table) => (
            <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <InputGroup className="w-full sm:w-72">
                  <InputGroupAddon>
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Search action, username, IP..."
                    aria-label="Search audit logs"
                  />
                  {search && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        onClick={() => {
                          setSearch("");
                          setPage(1);
                        }}
                        aria-label="Clear search"
                      >
                        <X />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>

                <Select
                  value={selectedAction || "__all__"}
                  onValueChange={(val) => {
                    setSelectedAction(val === "__all__" || !val ? "" : val);
                    setPage(1);
                  }}
                >
                  <SelectTrigger
                    className="w-full sm:w-56"
                    aria-label="Filter by action"
                  >
                    <SelectValue placeholder="All Actions">
                      {selectedAction || "All Actions"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Actions</SelectItem>
                    <SelectItem value="AUTH_LOGIN">AUTH_LOGIN</SelectItem>
                    <SelectItem value="AUTH_LOGIN_FAILED">
                      AUTH_LOGIN_FAILED
                    </SelectItem>
                    <SelectItem value="AUTH_LOGOUT">AUTH_LOGOUT</SelectItem>
                    <SelectItem value="AUTH_CHANGE_PASSWORD">
                      AUTH_CHANGE_PASSWORD
                    </SelectItem>
                    <SelectItem value="USER_CREATE">USER_CREATE</SelectItem>
                    <SelectItem value="USER_UPDATE">USER_UPDATE</SelectItem>
                    <SelectItem value="USER_RESET_PASSWORD">
                      USER_RESET_PASSWORD
                    </SelectItem>
                    <SelectItem value="USER_DELETE">USER_DELETE</SelectItem>
                    <SelectItem value="REQUEST_STATUS_UPDATE">
                      REQUEST_STATUS_UPDATE
                    </SelectItem>
                    <SelectItem value="REQUEST_DELETE">
                      REQUEST_DELETE
                    </SelectItem>
                    <SelectItem value="DB_CLEAR_REQUESTS">
                      DB_CLEAR_REQUESTS
                    </SelectItem>
                    <SelectItem value="DB_CLEAR_LOGS">DB_CLEAR_LOGS</SelectItem>
                    <SelectItem value="DB_CLEAR_SYNC_HISTORY">
                      DB_CLEAR_SYNC_HISTORY
                    </SelectItem>
                    <SelectItem value="DB_RESET">DB_RESET</SelectItem>
                    <SelectItem value="SYNC_STARTED">SYNC_STARTED</SelectItem>
                    <SelectItem value="SYNC_COMPLETED">
                      SYNC_COMPLETED
                    </SelectItem>
                    <SelectItem value="SYNC_FAILED">SYNC_FAILED</SelectItem>
                    <SelectItem value="SYNC_CANCELLED">
                      SYNC_CANCELLED
                    </SelectItem>
                  </SelectContent>
                </Select>

                {hasActiveFilters && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw data-icon="inline-start" />
                    <span>Reset</span>
                  </Button>
                )}
              </div>

              <div className="shrink-0">
                <DataTableViewOptions
                  table={table}
                  columnLabels={LOG_COLUMN_LABELS}
                />
              </div>
            </div>
          )}
          emptyState={
            <Empty className="py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Logs />
                </EmptyMedia>
                <EmptyTitle>No audit records</EmptyTitle>
                <EmptyDescription>
                  No audit records match the active criteria.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          }
          footer={() => (
            <DataTablePagination
              page={page}
              totalPages={totalPages}
              totalRecords={totalLogs}
              visibleCount={logs.length}
              onPageChange={handlePageChange}
              isLoading={loading}
              itemLabel="events"
            />
          )}
        />
      </div>

      <Dialog
        open={selectedLog !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Audit Event Detail</DialogTitle>
            {selectedLog && (
              <DialogDescription className="font-mono text-xs">
                #{selectedLog.id} ·{" "}
                {formatThaiDateTime(selectedLog.timestamp, {
                  includeSeconds: true,
                })}
              </DialogDescription>
            )}
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Card size="sm">
                  <CardContent className="space-y-0.5">
                    <span className="block text-[10px] text-muted-foreground">
                      Event ID
                    </span>
                    <span className="font-mono font-semibold">
                      #{selectedLog.id}
                    </span>
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardContent className="space-y-0.5">
                    <span className="block text-[10px] text-muted-foreground">
                      Actor
                    </span>
                    <span className="font-mono font-medium">
                      {selectedLog.username || "System"} (
                      {selectedLog.role || "n/a"})
                    </span>
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardContent className="space-y-0.5">
                    <span className="block text-[10px] text-muted-foreground">
                      Target
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {selectedLog.target_type || "-"}
                      {selectedLog.target_id
                        ? `:${selectedLog.target_id}`
                        : ""}
                    </span>
                  </CardContent>
                </Card>
                <Card size="sm">
                  <CardContent className="space-y-1">
                    <span className="block text-[10px] text-muted-foreground">
                      Status
                    </span>
                    <Badge
                      variant={
                        selectedLog.status === "success"
                          ? "secondary"
                          : "destructive"
                      }
                    >
                      {selectedLog.status.toUpperCase()}
                    </Badge>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Event Payload</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => handleCopyDetails(selectedLog.details)}
                  >
                    {copied ? (
                      <Check data-icon="inline-start" />
                    ) : (
                      <Copy data-icon="inline-start" />
                    )}
                    <span>{copied ? "Copied" : "Copy payload"}</span>
                  </Button>
                </div>
                <pre className="max-h-72 overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
                  {selectedLog.details
                    ? formatJson(selectedLog.details)
                    : "(No additional payload recorded)"}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedLog(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
