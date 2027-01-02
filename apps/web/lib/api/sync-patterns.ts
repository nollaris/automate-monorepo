import type { AdScriptCatalog } from "@/lib/adscript";
import { apiClient, extractErrorMessage } from "./client";

export type SyncPatternType =
  | "ref_no_allow"
  | "ref_no_extract"
  | "block_marker"
  | "request_type"
  | "infra_system"
  | "hospital_checkbox_prefix"
  | "thai_name_prefix"
  | "html_stop_word"
  | "hospital_name_prefix"
  | "adscript_multisite_prefix";

export type SyncPatternMatchMode = "prefix" | "contains" | "exact" | "regex";

export interface SyncPatternItem {
  id: number;
  pattern_type: SyncPatternType;
  pattern_value: string;
  match_mode: SyncPatternMatchMode;
  target_value: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  updated_by: number | null;
  updated_by_username: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface SyncPatternPayload {
  pattern_type: SyncPatternType;
  pattern_value: string;
  match_mode: SyncPatternMatchMode;
  target_value?: string | null;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface SyncPatternTestMatch {
  id: number;
  pattern_type: string;
  pattern_value: string;
  match_mode: string;
  target_value: string | null;
  sort_order: number;
  matched_text: string;
}

export interface SyncPatternTestResult {
  sample: string;
  matched: boolean;
  matches: SyncPatternTestMatch[];
}

export const syncPatternService = {
  async listPatterns(params?: {
    pattern_type?: string;
    is_active?: boolean;
  }): Promise<SyncPatternItem[]> {
    const { data, error } = await apiClient.GET("/api/v1/sync-patterns", {
      params: {
        query: {
          pattern_type: params?.pattern_type,
          is_active: params?.is_active,
        },
      },
    });
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถดึงรายการรูปแบบการซิงก์ได้"),
      );
    }
    return (data.data || []) as unknown as SyncPatternItem[];
  },

  async createPattern(payload: SyncPatternPayload): Promise<SyncPatternItem> {
    const { data, error } = await apiClient.POST("/api/v1/sync-patterns", {
      body: {
        pattern_type: payload.pattern_type,
        pattern_value: payload.pattern_value,
        match_mode: payload.match_mode,
        target_value: payload.target_value ?? null,
        description: payload.description ?? null,
        sort_order: payload.sort_order,
        is_active: payload.is_active,
      },
    });
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถเพิ่มรูปแบบการซิงก์ได้"),
      );
    }
    return data.data as unknown as SyncPatternItem;
  },

  async updatePattern(
    patternId: number,
    payload: SyncPatternPayload,
  ): Promise<SyncPatternItem> {
    const { data, error } = await apiClient.PUT(
      "/api/v1/sync-patterns/{pattern_id}",
      {
        params: { path: { pattern_id: patternId } },
        body: {
          pattern_type: payload.pattern_type,
          pattern_value: payload.pattern_value,
          match_mode: payload.match_mode,
          target_value: payload.target_value ?? null,
          description: payload.description ?? null,
          sort_order: payload.sort_order,
          is_active: payload.is_active,
        },
      },
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถแก้ไขรูปแบบการซิงก์ได้"),
      );
    }
    return data.data as unknown as SyncPatternItem;
  },

  async deletePattern(patternId: number) {
    const { data, error } = await apiClient.DELETE(
      "/api/v1/sync-patterns/{pattern_id}",
      {
        params: { path: { pattern_id: patternId } },
      },
    );
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถลบรูปแบบการซิงก์ได้"),
      );
    }
    return data;
  },

  async testPatterns(params: {
    sample: string;
    pattern_type?: string | null;
    draft?: {
      pattern_type: SyncPatternType;
      pattern_value: string;
      match_mode: SyncPatternMatchMode;
      target_value?: string | null;
      sort_order?: number;
    } | null;
  }): Promise<SyncPatternTestResult> {
    const { data, error } = await apiClient.POST("/api/v1/sync-patterns/test", {
      body: {
        sample: params.sample,
        pattern_type: params.pattern_type ?? null,
        draft: params.draft
          ? {
              pattern_type: params.draft.pattern_type,
              pattern_value: params.draft.pattern_value,
              match_mode: params.draft.match_mode,
              target_value: params.draft.target_value ?? null,
              sort_order: params.draft.sort_order ?? 0,
            }
          : null,
      },
    });
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถทดสอบรูปแบบการซิงก์ได้"),
      );
    }
    return data.data as unknown as SyncPatternTestResult;
  },

  async getAdScriptCatalog(): Promise<AdScriptCatalog> {
    const { data, error } = await apiClient.GET(
      "/api/v1/sync-patterns/adscript-catalog",
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "ไม่สามารถโหลดข้อมูลรูปแบบโรงพยาบาลได้"),
      );
    }
    return data.data as unknown as AdScriptCatalog;
  },
};
