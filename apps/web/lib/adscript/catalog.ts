import type { RequestHospitalItem, RequestRecord } from "@/types/domain";

export type HospitalNetwork = "PAOLO" | "PHYATHAI";

export interface BranchMetadata {
  /** Internal shorthand office identifier (e.g., "PT1", "PLR"). */
  officeCode: string;
  /** Parent hospital network. */
  network: HospitalNetwork;
  /** Active Directory DNS domain used for the UPN suffix. */
  adDomain: string;
  /** Primary external e-mail suffix. */
  emailDomain: string;
  /** Full distinguished name (DN) of the target OU in the user's AD domain. */
  targetAdOu: string;
  /** Full distinguished name (DN) of the target OU in the Exchange on-prem forest. */
  targetEmailOu: string;
  /** Default distribution groups assigned to users of this branch. */
  defaultGroups: readonly string[];
}

export type AdUserRecord =
  | RequestRecord
  | {
      /** Request tracking number (e.g., "ITUPYT1/2026/001"). */
      "Ref No"?: string;
      /** Thai full name. */
      "ชื่อผู้ขอ (ภาษาไทย)"?: string;
      /** Job title in Thai or English. */
      ตำแหน่ง?: string;
      /** Corporate employee identifier. */
      รหัสพนักงานผู้ขอ?: string;
      /** Thai national citizen ID. */
      เลขที่บัตรประชาชน?: string;
      /** Office / branch text, used only when the Ref No prefix is not recognised. */
      สังกัด?: string;
      /** Catch-all for additional dynamic HR attributes (e.g., proxy flags). */
      [key: string]: unknown;
    };

export interface AdScriptParams {
  /** Source request record. */
  record: AdUserRecord;
  /** sAMAccountName / login ID. */
  username: string;
  /** Full English display name (e.g., "Somchai Jaidee"). */
  displayName: string;
  /** Department name. */
  department: string;
  /** Plaintext initial password. Treat the generated script as a secret. */
  password: string;
  /** Additional group names to assign. */
  memberOf?: string[];
  /** Require a password change at first logon. Defaults to `true` for AD. */
  forcePasswordChange?: boolean;
}

export interface EmailScriptParams extends AdScriptParams {
  /** Domain Controller FQDN used for the ADSI bind. */
  domainController?: string;
  /** Root DN of the Exchange forest; used for the group lookup and UPN suffix. */
  rootDn?: string;
}

export type ProvisioningErrorCode =
  | "UNKNOWN_BRANCH"
  | "INVALID_USERNAME"
  | "INVALID_DISPLAY_NAME"
  | "INVALID_PASSWORD";

/** Raised when a request cannot be turned into a safe, correct script. */
export class ProvisioningError extends Error {
  readonly code: ProvisioningErrorCode;

  constructor(code: ProvisioningErrorCode, message: string) {
    super(message);
    this.name = "ProvisioningError";
    this.code = code;
  }
}

export const RECORD_FIELD = {
  REF_NO: "Ref No",
  NAME_TH: "ชื่อผู้ขอ (ภาษาไทย)",
  JOB_TITLE: "ตำแหน่ง",
  EMPLOYEE_ID: "รหัสพนักงานผู้ขอ",
  CITIZEN_ID: "เลขที่บัตรประชาชน",
  OFFICE: "สังกัด",
} as const;

export const MISSING_VALUE_PLACEHOLDER: string | null = "No data";
export const PROXY_GROUP_NAME = "Proxy-General";

export const AD_TRIGGER_FIELDS = [
  "Domain Phyathai (AD)",
  "Domain Paolo (AD)",
  "External Web App",
  "Internet",
] as const;

export const PROXY_TRIGGER_FIELDS = ["External Web App", "Internet"] as const;
export const VPN_TRIGGER_FIELD = "VPN (เฉพาะรังสีแพทย์)";
export const TRUTHY_FLAGS: ReadonlySet<string> = new Set(["Y", "YES", "TRUE"]);

export const EXCHANGE_ROOT_DN = "DC=g5,DC=local";
export const EXCHANGE_DOMAIN_CONTROLLER = "g5ad1.g5.local";
export const EXCHANGE_ACCOUNT_DOMAIN = "g5.local";
export const EXCHANGE_ROUTING_DOMAIN = "pytpl.mail.onmicrosoft.com";

interface NetworkProfile {
  network: HospitalNetwork;
  emailDomain: string;
  exchangeParentOu: string;
  memberGroup: string;
}

interface AdForest {
  adDomain: string;
  targetAdOu: string;
}

const PHYATHAI_NETWORK: NetworkProfile = {
  network: "PHYATHAI",
  emailDomain: "phyathai.com",
  exchangeParentOu: "PHYATHAI",
  memberGroup: "DG-PhyathaiMember",
};

const PAOLO_NETWORK: NetworkProfile = {
  network: "PAOLO",
  emailDomain: "paolohospital.com",
  exchangeParentOu: "PAOLOHOSPITAL",
  memberGroup: "DG-PaoloMember",
};

const PHYATHAI_FOREST: AdForest = {
  adDomain: "phyathai.com",
  targetAdOu: "OU=Sites,DC=phyathai,DC=com",
};

const PAOLO_FOREST: AdForest = {
  adDomain: "paolohospital.local",
  targetAdOu: "OU=PAOLOHOSPITAL,DC=paolohospital,DC=local",
};

function createBranch(
  officeCode: string,
  profile: NetworkProfile,
  forest: AdForest,
  siteGroup?: string,
): BranchMetadata {
  return {
    officeCode,
    network: profile.network,
    adDomain: forest.adDomain,
    emailDomain: profile.emailDomain,
    targetAdOu: forest.targetAdOu,
    targetEmailOu: `OU=${officeCode},OU=${profile.exchangeParentOu},${EXCHANGE_ROOT_DN}`,
    defaultGroups: siteGroup
      ? [profile.memberGroup, siteGroup]
      : [profile.memberGroup],
  };
}

const BRANCHES: readonly BranchMetadata[] = [
  createBranch("PT1", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-Phyathai1"),
  createBranch("PT2", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-Phyathai2"),
  createBranch("PT3", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-Phyathai3"),
  createBranch("PTS", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-PhyathaiSriracha"),
  createBranch("PTN", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-PhyathaiNawamin"),
  createBranch("PTW", PHYATHAI_NETWORK, PHYATHAI_FOREST, "DG-PhyathaiBowin"),
  createBranch("PPG", PHYATHAI_NETWORK, PHYATHAI_FOREST),
  // PTP: Phyathai mailbox/brand, but the AD account lives in the Paolo forest.
  createBranch(
    "PTP",
    PHYATHAI_NETWORK,
    PAOLO_FOREST,
    "DG-PhyathaiPhaholyothin",
  ),
  createBranch("PLC", PAOLO_NETWORK, PAOLO_FOREST, "DG-PaoloChokchai4"),
  createBranch("PLS", PAOLO_NETWORK, PAOLO_FOREST, "DG-PaoloSamutprakarn"),
  createBranch("PLR", PAOLO_NETWORK, PAOLO_FOREST, "DG-PaoloRangsit"),
  createBranch("PLK", PAOLO_NETWORK, PAOLO_FOREST, "DG-PaoloKaset"),
  createBranch("PLD", PAOLO_NETWORK, PAOLO_FOREST, "DG-PaoloPhrapradaeng"),
];

/** Multi-site PPG branch on the Paolo forest & Exchange hierarchy. */
const PPG_PAOLO_BRANCH: BranchMetadata = createBranch(
  "PPG",
  PAOLO_NETWORK,
  PAOLO_FOREST,
);

/** Office code -> branch metadata for every supported facility. */
export const BRANCH_REGISTRY: Readonly<Record<string, BranchMetadata>> =
  Object.freeze(
    Object.fromEntries(BRANCHES.map((branch) => [branch.officeCode, branch])),
  );

/** Normalized Thai hospital name (without รพ./โรงพยาบาล prefix) -> office code. */
const HOSPITAL_NAME_TO_CODE_MAP: Readonly<Record<string, string>> = {
  "พญาไท 1": "PT1",
  พญาไท1: "PT1",
  "พญาไท 2": "PT2",
  พญาไท2: "PT2",
  "พญาไท 3": "PT3",
  พญาไท3: "PT3",
  "พญาไท ศรีราชา": "PTS",
  "พญาไท นวมินทร์": "PTN",
  "พญาไท บ่อวิน": "PTW",
  "พญาไท พหลโยธิน": "PTP",
  "เปาโล พหลโยธิน": "PTP",
  "เปาโล โชคชัยสี่": "PLC",
  "เปาโล โชคชัย 4": "PLC",
  "เปาโล สมุทรปราการ": "PLS",
  "เปาโล รังสิต": "PLR",
  "เปาโล เกษตร": "PLK",
  "เปาโล พระประแดง": "PLD",
};

const PREFIX_TO_OFFICE_MAP: Readonly<Record<string, string>> = {
  ITUPYT1: "PT1",
  ITUPYT2: "PT2",
  ITUPYT3: "PT3",
  ITUPYTS: "PTS",
  ITUPYTN: "PTN",
  ITUPTW: "PTW",
  ITUPPCL: "PPG",
  ITUPTP: "PTP",
  ITUPLP: "PTP",
  ITUPLD: "PLD",
  ITUPLC: "PLC",
  ITUPLS: "PLS",
  ITUPLR: "PLR",
  ITUPLK: "PLK",
};

const SORTED_PREFIXES: readonly string[] = Object.keys(
  PREFIX_TO_OFFICE_MAP,
).sort((a, b) => b.length - a.length);

/** Returns true when a value is empty, all zeros, dashes only, or a placeholder like "No data". */
export function isMissingOrNoData(val: string | undefined | null): boolean {
  if (!val) return true;
  const s = val.trim();
  if (!s || /^[-—_]+$/.test(s) || /^0+$/.test(s)) return true;
  const lower = s.toLowerCase();
  return (
    lower === "no data" ||
    lower === "n/a" ||
    lower === "none" ||
    lower === "null"
  );
}

/** Trims a request value to a single line; returns "" when empty. */
export function normalizeText(value: unknown): string {
  return value == null
    ? ""
    : String(value)
        .replace(/[\u0000-\u001F\u007F]+/g, " ")
        .trim();
}

/** Normalises an optional field, returning the missing-value placeholder when empty/000/-. */
export function sanitizeOptionalValue(value: unknown): string {
  const text = normalizeText(value);
  if (!text || isMissingOrNoData(text)) {
    return MISSING_VALUE_PLACEHOLDER ?? "";
  }
  return text;
}

/** Reads a record field, applying the optional missing-value placeholder. */
export function readRecordField(record: AdUserRecord, field: string): string {
  const rec = record as Record<string, unknown>;
  return sanitizeOptionalValue(rec[field]);
}

function findBranch(officeCode: string): BranchMetadata | undefined {
  return Object.prototype.hasOwnProperty.call(BRANCH_REGISTRY, officeCode)
    ? BRANCH_REGISTRY[officeCode]
    : undefined;
}

interface NormalizedHospitalSelection {
  code: string;
  hospitalGroup: string;
}

function resolveHospitalCodeFromName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "";

  const upper = trimmed.toUpperCase();
  if (findBranch(upper)) return upper;

  const withoutPrefix = trimmed
    .replace(/^(?:โรงพยาบาล|รพ\.?)\s*/u, "")
    .replace(/\s+/g, " ")
    .trim();

  return HOSPITAL_NAME_TO_CODE_MAP[withoutPrefix] ?? "";
}

function normalizeHospitalSelections(
  hospitals?: ReadonlyArray<Partial<RequestHospitalItem>> | string | null,
): NormalizedHospitalSelection[] {
  const items: NormalizedHospitalSelection[] = [];
  const seen = new Set<string>();

  const pushItem = (rawCode: string, rawName: string, rawGroup: string) => {
    const code =
      rawCode.trim().toUpperCase() || resolveHospitalCodeFromName(rawName);
    const hospitalGroup = rawGroup.trim().toLowerCase();
    const dedupeKey = code || rawName.trim().toLowerCase();
    if (!dedupeKey || seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    items.push({ code, hospitalGroup });
  };

  if (Array.isArray(hospitals)) {
    for (const h of hospitals) {
      if (!h) continue;
      pushItem(h.code ?? "", h.name_th ?? "", h.hospital_group ?? "");
    }
  } else if (typeof hospitals === "string" && hospitals.trim()) {
    for (const part of hospitals.split(",")) {
      const cleaned = part.trim();
      if (!cleaned || isMissingOrNoData(cleaned)) continue;
      pushItem("", cleaned, "");
    }
  }

  return items;
}

function resolveItuppclBranch(
  refNo: string | null | undefined,
  officeFallback: string | null | undefined,
  hospitals?: ReadonlyArray<Partial<RequestHospitalItem>> | string | null,
): BranchMetadata {
  const selected = normalizeHospitalSelections(hospitals);

  if (selected.length === 0) {
    return BRANCH_REGISTRY.PPG!;
  }

  if (selected.length === 1) {
    const only = selected[0]!;
    const branch = only.code ? findBranch(only.code) : undefined;
    if (!branch) {
      throw new ProvisioningError(
        "UNKNOWN_BRANCH",
        `ไม่สามารถระบุสาขาสำหรับโรงพยาบาล ITUPPCL ได้ (เลขที่คำขอ: "${refNo ?? ""}", สังกัด: "${officeFallback ?? ""}", รหัสโรงพยาบาล: "${only.code || "-"}")`,
      );
    }
    return branch;
  }

  const hasPaolo = selected.some((h) => {
    if (h.hospitalGroup === "paolo") return true;
    const branch = h.code ? findBranch(h.code) : undefined;
    return branch?.network === "PAOLO";
  });

  return hasPaolo ? PPG_PAOLO_BRANCH : BRANCH_REGISTRY.PPG!;
}

/**
 * Resolves the branch from the Ref No prefix, falling back to the office text.
 */
export function resolveBranchMetadata(
  refNo?: string | null,
  officeFallback?: string | null,
  hospitals?: ReadonlyArray<Partial<RequestHospitalItem>> | string | null,
): BranchMetadata {
  const normalizedRef = (refNo ?? "").trim().toUpperCase();
  const matchedPrefix = SORTED_PREFIXES.find((prefix) =>
    normalizedRef.startsWith(prefix),
  );

  if (matchedPrefix === "ITUPPCL") {
    return resolveItuppclBranch(refNo, officeFallback, hospitals);
  }

  const officeCode = matchedPrefix
    ? PREFIX_TO_OFFICE_MAP[matchedPrefix]
    : (officeFallback ?? "").trim().toUpperCase();

  const branch = findBranch(officeCode);
  if (!branch) {
    throw new ProvisioningError(
      "UNKNOWN_BRANCH",
      `ไม่สามารถระบุสาขาได้ (เลขที่คำขอ: "${refNo ?? ""}", สังกัด: "${officeFallback ?? ""}", รหัสที่ใช้จับคู่: "${officeCode || "-"}")`,
    );
  }
  return branch;
}

/** Resolves branch metadata directly from a request record, including hospital selections. */
export function resolveBranchMetadataForRecord(
  record: AdUserRecord,
): BranchMetadata {
  const rec = record as Record<string, unknown>;
  const hospitals =
    Array.isArray(rec.hospitals) && rec.hospitals.length > 0
      ? (rec.hospitals as ReadonlyArray<Partial<RequestHospitalItem>>)
      : typeof rec["โรงพยาบาล"] === "string" && rec["โรงพยาบาล"].trim()
        ? rec["โรงพยาบาล"]
        : undefined;

  return resolveBranchMetadata(
    record[RECORD_FIELD.REF_NO] as string | undefined,
    record[RECORD_FIELD.OFFICE] as string | undefined,
    hospitals,
  );
}

/** Whether the request requires creating an Active Directory account. */
export function shouldCreateAdAccount(record: AdUserRecord): boolean {
  const rec = record as Record<string, unknown>;
  return AD_TRIGGER_FIELDS.some((field) =>
    TRUTHY_FLAGS.has(normalizeText(rec[field]).toUpperCase()),
  );
}

/** Whether the user should be enrolled in the proxy access group. */
export function shouldAssignProxyGroup(record: AdUserRecord): boolean {
  const rec = record as Record<string, unknown>;
  return PROXY_TRIGGER_FIELDS.some((field) =>
    TRUTHY_FLAGS.has(normalizeText(rec[field]).toUpperCase()),
  );
}

/** Whether the request is a radiologist VPN account request. */
export function isVpnRequest(record: AdUserRecord): boolean {
  const rec = record as Record<string, unknown>;
  return TRUTHY_FLAGS.has(normalizeText(rec[VPN_TRIGGER_FIELD]).toUpperCase());
}
