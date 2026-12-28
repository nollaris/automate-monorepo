import type { components } from "@repo/api-client";
import type { RequestAuditTrailItem, RequestRecord } from "@/types/domain";
import {
  API_BASE,
  ApiHttpError,
  apiClient,
  authFetch,
  extractErrorMessage,
} from "./client";

export interface GetRequestsQueryOptions {
  page?: number;
  limit?: number;
  q?: string;
  status?: "all" | "pending" | "completed";
  scope?: "all" | "ad" | "email" | "internet" | "webapp" | "vpn";
  hospital?: string;
  assignee?: string;
  sortBy?: string;
  order?: "asc" | "desc";
  signal?: AbortSignal;
}

export interface EntitlementCounts {
  ad: number;
  mailbox: number;
  internet: number;
  webapp: number;
  vpn: number;
}

export interface DailyIntakeBucket {
  date_key: string;
  completed: number;
  pending: number;
  total: number;
}

export interface RequestsSummaryResponse {
  total: number;
  completed: number;
  pending: number;
  unassigned_pending?: number;
  proxy_warning_count?: number;
  oldest_pending_at?: string | null;
  entitlement_counts?: EntitlementCounts;
  pending_entitlement_counts?: EntitlementCounts;
  daily_intake?: DailyIntakeBucket[];
  recent_records: RequestRecord[];
}

export interface RequestHospitalFilterOption {
  code: string;
  name_th: string;
  name_en?: string | null;
  hospital_group?: string | null;
}

export interface RequestScopeFilterOption {
  code: string;
  name_th: string;
  name_en?: string | null;
  sort_order?: number;
}

export interface RequestAssigneeFilterOption {
  id: number;
  username: string;
  full_name?: string;
  role: string;
}

export interface RequestFilterOptionsResponse {
  hospitals: RequestHospitalFilterOption[];
  scopes: RequestScopeFilterOption[];
  assignees?: RequestAssigneeFilterOption[];
}

export interface UpdateRequesterPayload {
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  citizen_id?: string | null;
  position?: string | null;
  department_affil?: string | null;
  division?: string | null;
  department?: string | null;
}

export const requestService = {
  async getData(optionsOrQ?: string | GetRequestsQueryOptions): Promise<{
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
  }> {
    const query: {
      page?: number;
      limit?: number;
      q?: string;
      status?: "all" | "pending" | "completed";
      scope?: "all" | "ad" | "email" | "internet" | "webapp" | "vpn";
      hospital?: string;
      assignee?: string;
      sort_by?: string;
      order?: string;
    } = {};
    let signal: AbortSignal | undefined;

    if (typeof optionsOrQ === "string") {
      if (optionsOrQ) query.q = optionsOrQ;
    } else if (optionsOrQ && typeof optionsOrQ === "object") {
      if (optionsOrQ.page) query.page = optionsOrQ.page;
      if (optionsOrQ.limit) query.limit = optionsOrQ.limit;
      if (optionsOrQ.q) query.q = optionsOrQ.q;
      if (optionsOrQ.status && optionsOrQ.status !== "all") {
        query.status = optionsOrQ.status;
      }
      if (optionsOrQ.scope && optionsOrQ.scope !== "all") {
        query.scope = optionsOrQ.scope;
      }
      if (optionsOrQ.hospital && optionsOrQ.hospital !== "all") {
        query.hospital = optionsOrQ.hospital;
      }
      if (optionsOrQ.assignee && optionsOrQ.assignee !== "all") {
        query.assignee = optionsOrQ.assignee;
      }
      if (optionsOrQ.sortBy) query.sort_by = optionsOrQ.sortBy;
      if (optionsOrQ.order) query.order = optionsOrQ.order;
      signal = optionsOrQ.signal;
    }

    const { data, error, response } = await apiClient.GET("/api/v1/requests", {
      params: { query },
      signal,
    });
    if (error || !data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "โหลดข้อมูลไม่สำเร็จ"),
        response.status,
      );
    }

    const records = (data.data || []) as unknown as RequestRecord[];
    const meta = data.meta as
      | {
          page: number;
          limit: number;
          total: number;
          total_pages: number;
          columns: string[];
        }
      | undefined;
    const columns = meta?.columns || [];
    const total = meta?.total !== undefined ? meta.total : records.length;

    return { records, columns, total, meta };
  },

  async getSummary(
    optionsOrSignal?:
      | AbortSignal
      | {
          q?: string;
          status?: "all" | "pending" | "completed";
          hospital?: string;
          assignee?: string;
          signal?: AbortSignal;
        },
  ): Promise<RequestsSummaryResponse> {
    const query: {
      q?: string;
      status?: "all" | "pending" | "completed";
      hospital?: string;
      assignee?: string;
    } = {};
    let signal: AbortSignal | undefined;

    if (optionsOrSignal instanceof AbortSignal) {
      signal = optionsOrSignal;
    } else if (optionsOrSignal && typeof optionsOrSignal === "object") {
      if (optionsOrSignal.q) query.q = optionsOrSignal.q;
      if (optionsOrSignal.status && optionsOrSignal.status !== "all") {
        query.status = optionsOrSignal.status;
      }
      if (optionsOrSignal.hospital && optionsOrSignal.hospital !== "all") {
        query.hospital = optionsOrSignal.hospital;
      }
      if (optionsOrSignal.assignee && optionsOrSignal.assignee !== "all") {
        query.assignee = optionsOrSignal.assignee;
      }
      signal = optionsOrSignal.signal;
    }

    const { data, error, response } = await apiClient.GET(
      "/api/v1/requests/summary",
      {
        params: { query },
        signal,
      },
    );
    if (error || !data?.data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "โหลดสรุปคำขอไม่สำเร็จ"),
        response.status,
      );
    }
    return data.data as unknown as RequestsSummaryResponse;
  },

  async getFilterOptions(
    signal?: AbortSignal,
  ): Promise<RequestFilterOptionsResponse> {
    const { data, error, response } = await apiClient.GET(
      "/api/v1/requests/filters",
      {
        signal,
      },
    );
    if (error || !data?.data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "โหลดตัวเลือกตัวกรองไม่สำเร็จ"),
        response.status,
      );
    }
    return data.data as unknown as RequestFilterOptionsResponse;
  },

  async autoAssignUnassigned(): Promise<{
    assigned_requests: number;
    message: string;
  }> {
    const { data, error } = await apiClient.POST(
      "/api/v1/requests/auto-assign",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "มอบหมายงานอัตโนมัติไม่สำเร็จ"),
      );
    }
    return data.data;
  },

  async getRequest(
    ref_no: string,
    signal?: AbortSignal,
  ): Promise<{ record: RequestRecord; columns: string[] }> {
    const { data, error, response } = await apiClient.GET(
      "/api/v1/requests/{ref_no}",
      {
        params: { path: { ref_no } },
        signal,
      },
    );
    if (error || !data?.data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "ไม่พบคำขอนี้"),
        response.status,
      );
    }
    const payload = data.data as {
      record?: RequestRecord;
      columns?: string[];
    };
    return {
      record: payload.record as RequestRecord,
      columns: payload.columns || [],
    };
  },

  async getAuditTrails(
    ref_no: string,
    signal?: AbortSignal,
  ): Promise<RequestAuditTrailItem[]> {
    const { data, error, response } = await apiClient.GET(
      "/api/v1/requests/{ref_no}/audit-trails",
      {
        params: { path: { ref_no } },
        signal,
      },
    );
    if (error || !data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "โหลดประวัติการดำเนินการไม่สำเร็จ"),
        response.status,
      );
    }
    const payload = data as {
      data?: { audit_trails?: RequestAuditTrailItem[] };
    };
    return payload.data?.audit_trails || [];
  },

  async updateRequester(
    ref_no: string,
    payload: UpdateRequesterPayload,
  ): Promise<{ record: RequestRecord; columns: string[] }> {
    const { data, error, response } = await apiClient.PATCH(
      "/api/v1/requests/{ref_no}",
      {
        params: { path: { ref_no } },
        body: payload,
      },
    );
    if (!response.ok || error || !data?.data) {
      throw new Error(
        extractErrorMessage(
          error,
          "ไม่สามารถบันทึกข้อมูลผู้ขอได้ กรุณาลองใหม่อีกครั้ง",
        ),
      );
    }
    const result = data.data as {
      record?: RequestRecord;
      columns?: string[];
    };
    return {
      record: result.record as RequestRecord,
      columns: result.columns || [],
    };
  },

  async toggleStatus(ref_no: string): Promise<{
    status: string;
    message: string;
    completed_by?: number | null;
    completed_by_username?: string | null;
    completed_at?: string | null;
  }> {
    const { data, error, response } = await apiClient.PATCH(
      "/api/v1/requests/{ref_no}/status",
      {
        params: { path: { ref_no } },
      },
    );
    if (!response.ok || error || !data?.data) {
      throw new Error(
        extractErrorMessage(
          error,
          "ไม่สามารถเปลี่ยนสถานะได้ กรุณาลองใหม่อีกครั้ง",
        ),
      );
    }
    return {
      status: data.data.status,
      message:
        data.data.status === "completed"
          ? "ดำเนินการเสร็จสิ้นแล้ว"
          : "เปิดคำขอใหม่เรียบร้อยแล้ว",
      completed_by: data.data.completed_by ?? null,
      completed_by_username: data.data.completed_by_username ?? null,
      completed_at: data.data.completed_at ?? null,
    };
  },

  async deleteRecord(ref_no: string) {
    const { data, error } = await apiClient.DELETE(
      "/api/v1/requests/{ref_no}",
      {
        params: { path: { ref_no } },
      },
    );
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "ลบคำขอไม่สำเร็จ"));
    }
    return data;
  },

  async clearAll() {
    const { data, error } = await apiClient.DELETE("/api/v1/requests");
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "ล้างฐานข้อมูลไม่สำเร็จ"));
    }
    return data;
  },

  async uploadPdfs(files: File[]): Promise<
    components["schemas"]["ApiResponse_UploadResultData_"] & {
      message: string;
    }
  > {
    const formData = new FormData();
    files.forEach((f) => formData.append("pdf_files", f));

    const res = await authFetch(`${API_BASE}/api/v1/uploads`, {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as
      | (components["schemas"]["ApiResponse_UploadResultData_"] & {
          message?: string;
        })
      | null;
    if (!res.ok || !data) {
      throw new Error(extractErrorMessage(data, "อัปโหลดไฟล์ไม่สำเร็จ"));
    }
    return {
      ...data,
      message:
        data.message ||
        `นำเข้าคำขอ ${data.data?.saved_count ?? 0} รายการสำเร็จ`,
    };
  },

  getExportUrl() {
    return `${API_BASE}/api/v1/exports`;
  },
};
