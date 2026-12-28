import type { HospitalSite } from "@/lib/api/hospitals";
import type { RequestFilterOptionsResponse } from "@/lib/api/requests";
import {
  buildServerQueryString,
  serverApiFetch,
  serverApiFetchEnvelope,
} from "@/lib/api/server-client";
import type { UrgentListResponse, UrgentRequestItem } from "@/lib/api/urgent";

export interface ServerUrgentListParams {
  page: number;
  limit: number;
  q?: string;
  status?: string;
  match_status?: string;
  hospital?: string;
  assignee?: string;
}

export async function getServerUrgentQueue(
  params: ServerUrgentListParams,
): Promise<{
  list: UrgentListResponse | null;
  filters: RequestFilterOptionsResponse | null;
}> {
  const qs = buildServerQueryString({
    page: params.page,
    limit: params.limit,
    q: params.q,
    status: params.status && params.status !== "all" ? params.status : undefined,
    match_status:
      params.match_status && params.match_status !== "all"
        ? params.match_status
        : undefined,
    hospital:
      params.hospital && params.hospital !== "all"
        ? params.hospital
        : undefined,
    assignee:
      params.assignee && params.assignee !== "all"
        ? params.assignee
        : undefined,
  });

  const [listRes, filtersRes] = await Promise.all([
    serverApiFetchEnvelope<UrgentRequestItem[], UrgentListResponse["meta"]>(
      `/api/v1/urgent${qs}`,
    ),
    serverApiFetch<RequestFilterOptionsResponse>("/api/v1/requests/filters"),
  ]);

  const items = listRes.data ?? [];
  return {
    list: listRes.error
      ? null
      : {
          data: items,
          meta: listRes.meta ?? {
            page: params.page,
            limit: params.limit,
            total: items.length,
            total_pages: 1,
          },
        },
    filters: filtersRes.data,
  };
}

export async function getServerUrgentDetail(id: string): Promise<{
  item: UrgentRequestItem | null;
  error: string | null;
}> {
  const numericId = Number(id);
  if (!id || !Number.isInteger(numericId) || numericId <= 0) {
    return { item: null, error: "Invalid urgent request identifier." };
  }
  const res = await serverApiFetch<UrgentRequestItem>(
    `/api/v1/urgent/${numericId}`,
  );
  return { item: res.data, error: res.error };
}

export async function getServerUrgentHospitals(): Promise<
  HospitalSite[] | null
> {
  const res = await serverApiFetch<HospitalSite[]>("/api/v1/hospitals");
  return res.data;
}

