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

export async function getServerRequestsList(
  params: ServerRequestsListParams,
): Promise<ServerRequestsQueueData["list"]> {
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

  const listRes = await serverApiFetchEnvelope<
    RequestRecord[],
    {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
      columns: string[];
    }
  >(`/api/v1/requests${listQs}`);

  const records = listRes.data ?? [];
  const meta = listRes.meta ?? undefined;

  return listRes.error
    ? null
    : {
        records,
        columns: meta?.columns ?? [],
        total: meta?.total ?? records.length,
        meta,
      };
}

export async function getServerRequestsFilters(): Promise<RequestFilterOptionsResponse | null> {
  const filtersRes = await serverApiFetch<RequestFilterOptionsResponse>(
    "/api/v1/requests/filters",
  );
  return filtersRes.data;
}

export async function getServerRequestsQueue(
  params: ServerRequestsListParams,
): Promise<ServerRequestsQueueData> {
  const [list, filters] = await Promise.all([
    getServerRequestsList(params),
    getServerRequestsFilters(),
  ]);

  return {
    list,
    summary: null,
    filters,
  };
}

export async function getServerRequestRecord(refNo: string): Promise<{
  record: RequestRecord | null;
  columns: string[];
  error: string | null;
}> {
  if (!refNo) {
    return {
      record: null,
      columns: [],
      error: "เลขที่คำขอไม่ถูกต้อง",
    };
  }
  const encoded = encodeURIComponent(refNo);
  const reqRes = await serverApiFetch<{
    record?: RequestRecord;
    columns?: string[];
  }>(`/api/v1/requests/${encoded}`);

  return {
    record: reqRes.data?.record ?? null,
    columns: reqRes.data?.columns ?? [],
    error: reqRes.error,
  };
}

export async function getServerRequestAuditTrail(refNo: string): Promise<{
  auditTrail: RequestAuditTrailItem[] | null;
  error: string | null;
}> {
  if (!refNo) {
    return {
      auditTrail: null,
      error: "เลขที่คำขอไม่ถูกต้อง",
    };
  }
  const encoded = encodeURIComponent(refNo);
  const auditRes = await serverApiFetch<RequestAuditTrailItem[]>(
    `/api/v1/requests/${encoded}/audit-trail`,
  );

  return {
    auditTrail: auditRes.data,
    error: auditRes.error,
  };
}

export async function getServerRequestDetail(refNo: string): Promise<{
  record: RequestRecord | null;
  columns: string[];
  auditTrail: RequestAuditTrailItem[] | null;
  error: string | null;
}> {
  const [recordRes, auditRes] = await Promise.all([
    getServerRequestRecord(refNo),
    getServerRequestAuditTrail(refNo),
  ]);

  return {
    record: recordRes.record,
    columns: recordRes.columns,
    auditTrail: auditRes.auditTrail,
    error: recordRes.error,
  };
}

