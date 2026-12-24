import { apiClient, extractErrorMessage } from "./client";

export type HospitalGroup = "phyathai" | "paolo" | "prasit" | "other";

export interface HospitalSite {
  id: number;
  code: string;
  name_th: string;
  name_en?: string | null;
  hospital_group: HospitalGroup;
  name_patterns: string[];
  ref_no_patterns: string[];
  is_active: boolean;
  request_count: number;
  user_count: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface HospitalPayload {
  code: string;
  name_th: string;
  name_en?: string | null;
  hospital_group: HospitalGroup;
  name_patterns: string[];
  ref_no_patterns: string[];
  is_active: boolean;
}

export const hospitalService = {
  async listHospitals(): Promise<{ hospitals: HospitalSite[] }> {
    const { data, error } = await apiClient.GET("/api/v1/hospitals");
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to retrieve hospital sites"),
      );
    }
    return { hospitals: (data.data || []) as unknown as HospitalSite[] };
  },

  async getHospital(hospitalId: number): Promise<HospitalSite> {
    const { data, error } = await apiClient.GET(
      "/api/v1/hospitals/{hospital_id}",
      {
        params: { path: { hospital_id: hospitalId } },
      },
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to retrieve hospital site"),
      );
    }
    return data.data as unknown as HospitalSite;
  },

  async createHospital(payload: HospitalPayload): Promise<HospitalSite> {
    const { data, error } = await apiClient.POST("/api/v1/hospitals", {
      body: {
        code: payload.code,
        name_th: payload.name_th,
        name_en: payload.name_en ?? null,
        hospital_group: payload.hospital_group,
        name_patterns: payload.name_patterns,
        ref_no_patterns: payload.ref_no_patterns,
        is_active: payload.is_active,
      },
    });
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to create hospital site"),
      );
    }
    return data.data as unknown as HospitalSite;
  },

  async updateHospital(
    hospitalId: number,
    payload: HospitalPayload,
  ): Promise<HospitalSite> {
    const { data, error } = await apiClient.PUT(
      "/api/v1/hospitals/{hospital_id}",
      {
        params: { path: { hospital_id: hospitalId } },
        body: {
          code: payload.code,
          name_th: payload.name_th,
          name_en: payload.name_en ?? null,
          hospital_group: payload.hospital_group,
          name_patterns: payload.name_patterns,
          ref_no_patterns: payload.ref_no_patterns,
          is_active: payload.is_active,
        },
      },
    );
    if (error || !data?.data) {
      throw new Error(
        extractErrorMessage(error, "Failed to update hospital site"),
      );
    }
    return data.data as unknown as HospitalSite;
  },

  async deleteHospital(hospitalId: number) {
    const { data, error } = await apiClient.DELETE(
      "/api/v1/hospitals/{hospital_id}",
      {
        params: { path: { hospital_id: hospitalId } },
      },
    );
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to delete hospital site"),
      );
    }
    return data;
  },
};
