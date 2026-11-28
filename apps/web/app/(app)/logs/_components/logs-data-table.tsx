"use client";

import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/app/_lib/auth-context";
import { auditService } from "@/lib/api";
import { logKeys } from "@/lib/query-keys";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { StatusToast } from "@/components/status-toast";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";
import {
  DataTable,
  DataTablePagination,
  DataTableToolbar,
  DataTableViewOptions,
} from "@repo/ui/components/data-table";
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
import { Logs, RotateCcw, Search, ShieldAlert, X } from "lucide-react";

const VALID_LIMITS = [20, 50, 100] as const;

function buildLogsQueryString(options: {
  page: number;
  limit: number;
  search: string;
  selectedAction: string;
}): string {
  const params = new URLSearchParams();
  if (options.page > 1) params.set("page", String(options.page));
  if (options.limit !== 20) params.set("limit", String(options.limit));
  if (options.search) params.set("q", options.search);
  if (options.selectedAction) params.set("action", options.selectedAction);
  const qs = params.toString();
  return qs ? `/logs?${qs}` : "/logs";
}

export function LogsDataTable() {
  const { user } = useAuth();
  const canViewLogs = user?.role === "admin" || user?.role === "audit";

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [search, setSearch] = useState("");
  const [selectedAction, setSelectedAction] = useState("");

  const hasInitializedUrlRef = useRef(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  const tableContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlPage = Number(params.get("page"));
    if (Number.isInteger(urlPage) && urlPage >= 1) {
      setPage(urlPage);
    }
    const urlLimit = Number(params.get("limit"));
    if ((VALID_LIMITS as readonly number[]).includes(urlLimit)) {
      setLimit(urlLimit);
    }
    const urlQ = params.get("q");
    if (urlQ !== null) {
      setSearch(urlQ);
    }
    const urlAction = params.get("action");
    if (urlAction !== null) {
      setSelectedAction(urlAction);
    }
    hasInitializedUrlRef.current = true;
  }, []);

  useEffect(() => {
    if (!hasInitializedUrlRef.current) return;
    const targetUrl = buildLogsQueryString({
      page,
      limit,
      search: debouncedSearch,
      selectedAction,
    });
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      window.history.replaceState(null, "", targetUrl);
    }
  }, [page, limit, debouncedSearch, selectedAction]);

  const queryParams = useMemo(
    () => ({
      page,
      limit,
      search: debouncedSearch || undefined,
      action: selectedAction || undefined,
    }),
    [page, limit, debouncedSearch, selectedAction],
  );

  const { data, isLoading, isFetching, isPlaceholderData, isError, error } =
    useQuery({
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
  const loading = isLoading || isPlaceholderData;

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

  const currentListUrl = useMemo(
    () =>
      buildLogsQueryString({
        page,
        limit,
        search: debouncedSearch,
        selectedAction,
      }),
    [page, limit, debouncedSearch, selectedAction],
  );

  const getViewHref = useCallback(
    (id: number) => {
      const base = `/logs/${id}`;
      return currentListUrl !== "/logs"
        ? `${base}?returnTo=${encodeURIComponent(currentListUrl)}`
        : base;
    },
    [currentListUrl],
  );

  const columns = useMemo(() => getLogColumns({ getViewHref }), [getViewHref]);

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
        <StatusToast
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
            <div className="rounded-lg border border-border bg-card p-3 space-y-2.5">
              <DataTableToolbar
                actions={
                  <DataTableViewOptions
                    table={table}
                    columnLabels={LOG_COLUMN_LABELS}
                  />
                }
              >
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
              </DataTableToolbar>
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
              pageSize={limit}
              pageSizeOptions={[20, 50, 100]}
              onPageChange={handlePageChange}
              onPageSizeChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              isLoading={loading}
              itemLabel="events"
            />
          )}
        />
      </div>
    </div>
  );
}
