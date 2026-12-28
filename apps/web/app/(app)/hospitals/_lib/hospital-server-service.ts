import type { HospitalSite } from "@/lib/api/hospitals";
import { serverApiFetch } from "@/lib/api/server-client";

export async function getServerHospitals(): Promise<{
  hospitals: HospitalSite[] | null;
  error: string | null;
}> {
  const result = await serverApiFetch<HospitalSite[]>("/api/v1/hospitals");
  return {
    hospitals: result.data,
    error: result.error,
  };
}

export async function getServerHospital(id: string) {
  const numericId = Number(id);
  if (!id || !Number.isInteger(numericId) || numericId <= 0) {
    return {
      data: null,
      error: "Invalid hospital identifier.",
      status: 400,
    };
  }
  return serverApiFetch<HospitalSite>(`/api/v1/hospitals/${numericId}`);
}

