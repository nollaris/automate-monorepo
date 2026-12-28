import type {
  RequestFilterOptionsResponse,
  RequestsSummaryResponse,
} from "@/lib/api/requests";
import {
  buildServerQueryString,
  serverApiFetch,
  serverApiFetchEnvelope,
} from "@/lib/api/server-client";
import type { RequestAuditTrailItem, RequestRecord } from "@/types/domain";

export interface ServerRequestsListParams {
  page: number;
  limit: number;
  q?: string;
  status: "pending" | "completed";
  scope?: string;
  hospital?: string;
  assignee?: string;
  sortBy?: string;
  order?: "asc" | "desc";
}

export interface ServerRequestsQueueData {
  list: {
    records: RequestRecord[];
    columns: string[];
    total: number;
    meta?: {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
      columns: string[];
    };
  } | null;
  summary: RequestsSummaryResponse | null;
  filters: RequestFilterOptionsResponse | null;
}

export async function getServerRequestsQueue(
  params: ServerRequestsListParams,
): Promise<ServerRequestsQueueData> {
  const listQs = buildServerQueryString({
    page: params.page,
    limit: params.limit,
    q: params.q,
    status: params.status,
    scope: params.scope && params.scope !== "all" ? params.scope : undefined,
    hospital:
      params.hospital && params.hospital !== "all"
        ? params.hospital
        : undefined,
    assignee:
      params.assignee && params.assignee !== "all"
        ? params.assignee
        : undefined,
    sort_by: params.sortBy,
    order: params.order,
  });

  const summaryQs = buildServerQueryString({
    q: params.q,
    status: params.status,
    hospital:
      params.hospital && params.hospital !== "all"
        ? params.hospital
        : undefined,
    assignee:
      params.assignee && params.assignee !== "all"
        ? params.assignee
        : undefined,
  });

  const [listRes, summaryRes, filtersRes] = await Promise.all([
    serverApiFetchEnvelope<
      RequestRecord[],
      {
        page: number;
        limit: number;
        total: number;
        total_pages: number;
        columns: string[];
      }
    >(`/api/v1/requests${listQs}`),
    serverApiFetch<RequestsSummaryResponse>(
      `/api/v1/requests/summary${summaryQs}`,
    ),
    serverApiFetch<RequestFilterOptionsResponse>("/api/v1/requests/filters"),
  ]);

  const records = listRes.data ?? [];
  const meta = listRes.meta ?? undefined;

  return {
    list: listRes.error
      ? null
      : {
          records,
          columns: meta?.columns ?? [],
          total: meta?.total ?? records.length,
          meta,
        },
    summary: summaryRes.data,
    filters: filtersRes.data,
  };
}

export async function getServerRequestDetail(refNo: string): Promise<{
  record: RequestRecord | null;
  columns: string[];
  auditTrail: RequestAuditTrailItem[] | null;
  error: string | null;
}> {
  if (!refNo) {
    return {
      record: null,
      columns: [],
      auditTrail: null,
      error: "Invalid request reference.",
    };
  }
  const encoded = encodeURIComponent(refNo);
  const [reqRes, auditRes] = await Promise.all([
    serverApiFetch<{ record?: RequestRecord; columns?: string[] }>(
      `/api/v1/requests/${encoded}`,
    ),
    serverApiFetch<RequestAuditTrailItem[]>(
      `/api/v1/requests/${encoded}/audit-trail`,
    ),
  ]);

  return {
    record: reqRes.data?.record ?? null,
    columns: reqRes.data?.columns ?? [],
    auditTrail: auditRes.data,
    error: reqRes.error,
  };
}

