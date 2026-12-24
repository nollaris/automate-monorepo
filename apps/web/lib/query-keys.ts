export interface RequestListQueryParams {
  page?: number;
  limit?: number;
  q?: string;
  status?: "all" | "pending" | "completed";
  scope?: string;
  hospital?: string;
  sortBy?: string;
  order?: "asc" | "desc";
}

export interface RequestSummaryQueryParams {
  q?: string;
  status?: "all" | "pending" | "completed";
  hospital?: string;
  assignee?: string;
}

export interface LogListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  action?: string;
  username?: string;
  start_date?: string;
  end_date?: string;
}

export const requestKeys = {
  all: ["requests"] as const,
  lists: () => [...requestKeys.all, "list"] as const,
  list: (params: RequestListQueryParams) =>
    [...requestKeys.lists(), params] as const,
  summary: (params?: RequestSummaryQueryParams) =>
    params
      ? ([...requestKeys.all, "summary", params] as const)
      : ([...requestKeys.all, "summary"] as const),
  filters: () => [...requestKeys.all, "filters"] as const,
  details: () => [...requestKeys.all, "detail"] as const,
  detail: (refNo: string) => [...requestKeys.details(), refNo] as const,
  auditTrails: (refNo: string) =>
    [...requestKeys.all, "audit-trails", refNo] as const,
};

export const logKeys = {
  all: ["logs"] as const,
  lists: () => [...logKeys.all, "list"] as const,
  list: (params: LogListQueryParams) => [...logKeys.lists(), params] as const,
  details: () => [...logKeys.all, "detail"] as const,
  detail: (id: number | string) => [...logKeys.details(), String(id)] as const,
};

export const syncKeys = {
  all: ["sync"] as const,
  scopes: () => [...syncKeys.all, "scopes"] as const,
  history: (limit = 30) => [...syncKeys.all, "history", limit] as const,
  historyDetail: (id: string) =>
    [...syncKeys.all, "history", "detail", id] as const,
  current: () => [...syncKeys.all, "current"] as const,
  job: (id: string) => [...syncKeys.all, "job", id] as const,
};

export const userKeys = {
  all: ["users"] as const,
  list: () => [...userKeys.all, "list"] as const,
  details: () => [...userKeys.all, "detail"] as const,
  detail: (id: number | string) => [...userKeys.details(), String(id)] as const,
};

export const hospitalKeys = {
  all: ["hospitals"] as const,
  list: () => [...hospitalKeys.all, "list"] as const,
  details: () => [...hospitalKeys.all, "detail"] as const,
  detail: (id: number | string) =>
    [...hospitalKeys.details(), String(id)] as const,
};

export const settingsKeys = {
  all: ["settings"] as const,
  dbStats: () => [...settingsKeys.all, "db-stats"] as const,
  autoSync: () => [...settingsKeys.all, "auto-sync"] as const,
  logRetention: () => [...settingsKeys.all, "log-retention"] as const,
};
