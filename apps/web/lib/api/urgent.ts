import { API_BASE, authFetch, extractErrorMessage } from "./client";

export type UrgentStatus =
  "pending" | "in_progress" | "completed" | "cancelled";
export type UrgentMatchStatus = "unmatched" | "needs_review" | "matched";

export interface UrgentHospitalItem {
  id: number;
  code: string;
  name_th: string;
}

export interface UrgentAccountItem {
  code: string;
  name_th: string;
  provisioned_username?: string | null;
}

export interface UrgentAssigneeItem {
  id: number;
  username: string;
  full_name: string;
  assignment_source: string;
}

export interface UrgentMatchedRequestSummary {
  id: number;
  ref_no: string;
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  req_type?: string | null;
  status?: string | null;
}

export interface UrgentMatchCandidate {
  id: number;
  request_id: number;
  ref_no: string;
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  req_type?: string | null;
  request_status?: string | null;
  hospital_codes: string;
  link_status: string;
  match_reason?: string | null;
  match_score: number;
  decided_at?: string | null;
  created_at?: string | null;
}

export interface UrgentRequestItem {
  id: number;
  urgent_code: string;
  request_id?: string | null;
  req_type: string;
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  position?: string | null;
  department_affil?: string | null;
  division?: string | null;
  department?: string | null;
  provisioned_username?: string | null;
  provisioned_email?: string | null;
  additional_info?: string | null;
  status: UrgentStatus;
  match_status: UrgentMatchStatus;
  matched_request_id?: number | null;
  matched_request?: UrgentMatchedRequestSummary | null;
  matched_at?: string | null;
  has_pdf: boolean;
  pdf_original_name?: string | null;
  pdf_size_bytes?: number | null;
  pdf_uploaded_at?: string | null;
  has_password: boolean;
  password_set_at?: string | null;
  password_expires_at?: string | null;
  password_purged_at?: string | null;
  hospitals: UrgentHospitalItem[];
  accounts: UrgentAccountItem[];
  assignees: UrgentAssigneeItem[];
  match_candidates: UrgentMatchCandidate[];
  created_by?: number | null;
  completed_by?: number | null;
  completed_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface UrgentPdfParseResult {
  temp_token: string;
  original_name: string;
  size_bytes: number;
  parsed_ok: boolean;
  warnings: string[];
  request_id: string;
  req_type: string;
  name_th: string;
  name_en: string;
  employee_id: string;
  position: string;
  department_affil: string;
  division: string;
  department: string;
  additional_info: string;
  hospital_ids: number[];
  hospital_labels: string[];
  account_codes: string[];
}

export interface UrgentCreatePayload {
  request_id?: string | null;
  req_type: string;
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  position?: string | null;
  department_affil?: string | null;
  division?: string | null;
  department?: string | null;
  provisioned_username?: string | null;
  provisioned_email?: string | null;
  password?: string | null;
  additional_info?: string | null;
  hospital_ids: number[];
  account_codes: string[];
  assignee_ids?: number[] | null;
  pdf_temp_token?: string | null;
  pdf_original_name?: string | null;
}

export interface UrgentUpdatePayload {
  request_id?: string | null;
  req_type?: string | null;
  name_th?: string | null;
  name_en?: string | null;
  employee_id?: string | null;
  position?: string | null;
  department_affil?: string | null;
  division?: string | null;
  department?: string | null;
  provisioned_username?: string | null;
  provisioned_email?: string | null;
  additional_info?: string | null;
  hospital_ids?: number[] | null;
  account_codes?: string[] | null;
  assignee_ids?: number[] | null;
}

export interface UrgentRefCheckResult {
  found: boolean;
  request?: UrgentMatchedRequestSummary | null;
  already_completed: boolean;
  already_matched_urgent_code?: string | null;
}

export interface UrgentListResponse {
  data: UrgentRequestItem[];
  meta: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

export interface UrgentPasswordRevealData {
  password: string;
  expires_at?: string | null;
}

export interface UrgentMatchRunResult {
  checked: number;
  auto_matched: number;
  needs_review: number;
  new_suggestions: number;
}

async function parseJsonOrThrow<T>(
  res: Response,
  fallback: string,
): Promise<T> {
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(extractErrorMessage(json, fallback));
  }
  return json as T;
}

export const urgentService = {
  async list(params: {
    page?: number;
    limit?: number;
    q?: string;
    status?: string;
    match_status?: string;
    hospital?: string;
    assignee?: string;
    signal?: AbortSignal;
  }): Promise<UrgentListResponse> {
    const qs = new URLSearchParams();
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.q) qs.set("q", params.q);
    if (params.status && params.status !== "all")
      qs.set("status", params.status);
    if (params.match_status && params.match_status !== "all") {
      qs.set("match_status", params.match_status);
    }
    if (params.hospital && params.hospital !== "all") {
      qs.set("hospital", params.hospital);
    }
    if (params.assignee && params.assignee !== "all") {
      qs.set("assignee", params.assignee);
    }
    const res = await authFetch(`${API_BASE}/api/v1/urgent?${qs.toString()}`, {
      signal: params.signal,
    });
    const json = await parseJsonOrThrow<{
      data: UrgentRequestItem[];
      meta?: UrgentListResponse["meta"];
    }>(res, "ไม่สามารถดึงรายการงานเร่งด่วนได้");
    return {
      data: json.data ?? [],
      meta: json.meta ?? {
        page: params.page ?? 1,
        limit: params.limit ?? 20,
        total: json.data?.length ?? 0,
        total_pages: 1,
      },
    };
  },

  async getById(
    id: number | string,
    signal?: AbortSignal,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/${encodeURIComponent(String(id))}`,
      {
        signal,
      },
    );
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่พบข้อมูลงานเร่งด่วน",
    );
    return json.data;
  },

  async parsePdf(file: File): Promise<UrgentPdfParseResult> {
    const formData = new FormData();
    formData.append("pdf_file", file);
    const res = await authFetch(`${API_BASE}/api/v1/urgent/parse-pdf`, {
      method: "POST",
      body: formData,
    });
    const json = await parseJsonOrThrow<{ data: UrgentPdfParseResult }>(
      res,
      "ไม่สามารถอ่านไฟล์ PDF ได้",
    );
    return json.data;
  },

  async create(payload: UrgentCreatePayload): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถบันทึกงานเร่งด่วนได้",
    );
    return json.data;
  },

  async update(
    id: number,
    payload: UrgentUpdatePayload,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถแก้ไขงานเร่งด่วนได้",
    );
    return json.data;
  },

  async checkRefNo(
    refNo: string,
    excludeUrgentId?: number,
    signal?: AbortSignal,
  ): Promise<UrgentRefCheckResult> {
    const qs = new URLSearchParams({ ref_no: refNo });
    if (excludeUrgentId) qs.set("exclude_urgent_id", String(excludeUrgentId));
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/check-ref?${qs.toString()}`,
      { signal },
    );
    const json = await parseJsonOrThrow<{ data: UrgentRefCheckResult }>(
      res,
      "ไม่สามารถตรวจสอบเลขที่คำขอได้",
    );
    return json.data;
  },

  async updateStatus(
    id: number,
    status: UrgentStatus,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถเปลี่ยนสถานะได้",
    );
    return json.data;
  },

  async uploadPdf(id: number, file: File): Promise<UrgentRequestItem> {
    const formData = new FormData();
    formData.append("pdf_file", file);
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}/pdf`, {
      method: "POST",
      body: formData,
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "อัปโหลดไฟล์ PDF ไม่สำเร็จ",
    );
    return json.data;
  },

  getPdfUrl(
    id: number,
    disposition: "inline" | "attachment" = "attachment",
  ): string {
    return `${API_BASE}/api/v1/urgent/${id}/pdf?disposition=${disposition}`;
  },

  async setPassword(
    id: number,
    password: string,
    retention_days?: number,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}/password`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, retention_days }),
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถบันทึกรหัสผ่านได้",
    );
    return json.data;
  },

  async revealPassword(id: number): Promise<UrgentPasswordRevealData> {
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/${id}/password/reveal`,
      {
        method: "POST",
      },
    );
    const json = await parseJsonOrThrow<{ data: UrgentPasswordRevealData }>(
      res,
      "ไม่สามารถดูรหัสผ่านได้",
    );
    return json.data;
  },

  async copyPassword(id: number): Promise<UrgentPasswordRevealData> {
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/${id}/password/copy`,
      {
        method: "POST",
      },
    );
    const json = await parseJsonOrThrow<{ data: UrgentPasswordRevealData }>(
      res,
      "ไม่สามารถคัดลอกรหัสผ่านได้",
    );
    return json.data;
  },

  async deletePassword(id: number): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}/password`, {
      method: "DELETE",
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถลบรหัสผ่านได้",
    );
    return json.data;
  },

  async runMatching(): Promise<UrgentMatchRunResult> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/match/run`, {
      method: "POST",
    });
    const json = await parseJsonOrThrow<{ data: UrgentMatchRunResult }>(
      res,
      "ไม่สามารถรันการจับคู่ได้",
    );
    return json.data;
  },

  async confirmMatch(
    id: number,
    request_id: number,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/${id}/match/confirm`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id }),
      },
    );
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถยืนยันการจับคู่ได้",
    );
    return json.data;
  },

  async rejectMatch(
    id: number,
    request_id: number,
  ): Promise<UrgentRequestItem> {
    const res = await authFetch(
      `${API_BASE}/api/v1/urgent/${id}/match/reject`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id }),
      },
    );
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถปฏิเสธรายการจับคู่ได้",
    );
    return json.data;
  },

  async unlinkMatch(id: number): Promise<UrgentRequestItem> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}/match`, {
      method: "DELETE",
    });
    const json = await parseJsonOrThrow<{ data: UrgentRequestItem }>(
      res,
      "ไม่สามารถยกเลิกการจับคู่ได้",
    );
    return json.data;
  },

  async delete(id: number): Promise<string> {
    const res = await authFetch(`${API_BASE}/api/v1/urgent/${id}`, {
      method: "DELETE",
    });
    const json = await parseJsonOrThrow<{ data: { message: string } }>(
      res,
      "ไม่สามารถลบงานเร่งด่วนได้",
    );
    return json.data.message;
  },
};
