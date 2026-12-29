import {
  isMissingOrNoData,
  resolveBranchMetadataForRecord,
  type AdScriptCatalog,
  type AdUserRecord,
} from "@/lib/adscript";
import { generateUsernameCandidates } from "@/lib/username";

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
  catalog?: AdScriptCatalog | null;
}): string {
  if (!params.catalog) return "";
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
    return resolveBranchMetadataForRecord(record, params.catalog).emailDomain;
  } catch {
    return "";
  }
}

export function deriveUrgentEmail(params: {
  username: string | null | undefined;
  requestId?: string | null;
  hospitals?: ReadonlyArray<{ code: string; name_th: string }>;
  catalog?: AdScriptCatalog | null;
}): string {
  const trimmedUsername = (params.username || "").trim();
  if (!trimmedUsername) return "";
  const domain = deriveUrgentEmailDomain({
    requestId: params.requestId,
    hospitals: params.hospitals,
    catalog: params.catalog,
  });
  return domain ? `${trimmedUsername}@${domain}` : "";
}
