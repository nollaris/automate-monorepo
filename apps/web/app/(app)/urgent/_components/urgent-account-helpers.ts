import {
  isMissingOrNoData,
  resolveBranchMetadataForRecord,
  type AdUserRecord,
} from "@/app/(app)/requests/_lib/adscript";
import { generateUsernameCandidates } from "@/app/(app)/requests/_lib/username";

export function deriveUrgentUsername(
  nameEn: string | null | undefined,
  employeeId: string | null | undefined,
): string {
  if (isMissingOrNoData(nameEn) && isMissingOrNoData(employeeId)) {
    return "";
  }
  return generateUsernameCandidates(nameEn, employeeId)[0] || "";
}

export function deriveUrgentEmailDomain(params: {
  requestId?: string | null;
  hospitals?: ReadonlyArray<{ code: string; name_th: string }>;
}): string {
  const hospitals = params.hospitals ?? [];
  const officeFallback = hospitals.length === 1 ? hospitals[0]?.code || "" : "";
  const record: AdUserRecord = {
    "Ref No": (params.requestId || "").trim(),
    สังกัด: officeFallback,
    hospitals: hospitals.map((h) => ({
      code: h.code,
      name_th: h.name_th,
    })),
  };
  try {
    return resolveBranchMetadataForRecord(record).emailDomain;
  } catch {
    return "";
  }
}

export function deriveUrgentEmail(params: {
  username: string | null | undefined;
  requestId?: string | null;
  hospitals?: ReadonlyArray<{ code: string; name_th: string }>;
}): string {
  const trimmedUsername = (params.username || "").trim();
  if (!trimmedUsername) return "";
  const domain = deriveUrgentEmailDomain({
    requestId: params.requestId,
    hospitals: params.hospitals,
  });
  return domain ? `${trimmedUsername}@${domain}` : "";
}
