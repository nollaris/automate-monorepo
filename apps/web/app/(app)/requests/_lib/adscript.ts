import type { RequestHospitalItem, RequestRecord } from "@/types/domain";

// ============================================================================
// Types & Contracts
// ============================================================================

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

// ============================================================================
// Configuration
// ============================================================================

export const RECORD_FIELD = {
  REF_NO: "Ref No",
  NAME_TH: "ชื่อผู้ขอ (ภาษาไทย)",
  JOB_TITLE: "ตำแหน่ง",
  EMPLOYEE_ID: "รหัสพนักงานผู้ขอ",
  CITIZEN_ID: "เลขที่บัตรประชาชน",
  OFFICE: "สังกัด",
} as const;

/**
 * Value written to AD when a request field is empty, all zeros, dashes, or a placeholder.
 */
const MISSING_VALUE_PLACEHOLDER: string | null = "No data";

const PROXY_GROUP_NAME = "Proxy-General";

/** Record columns that require provisioning an AD account. */
const AD_TRIGGER_FIELDS = [
  "Domain Phyathai (AD)",
  "Domain Paolo (AD)",
  "External Web App",
  "Internet",
] as const;

/** Record columns that, when truthy, grant Proxy-General group membership. */
const PROXY_TRIGGER_FIELDS = ["External Web App", "Internet"] as const;

const VPN_TRIGGER_FIELD = "VPN (เฉพาะรังสีแพทย์)";

const TRUTHY_FLAGS: ReadonlySet<string> = new Set(["Y", "YES", "TRUE"]);

const EXCHANGE_ROOT_DN = "DC=g5,DC=local";
const EXCHANGE_DOMAIN_CONTROLLER = "g5ad1.g5.local";
const EXCHANGE_ACCOUNT_DOMAIN = "g5.local";
const EXCHANGE_ROUTING_DOMAIN = "pytpl.mail.onmicrosoft.com";

// ============================================================================
// Branch Registry
// ============================================================================

interface NetworkProfile {
  network: HospitalNetwork;
  emailDomain: string;
  /** Parent OU name inside the Exchange forest. */
  exchangeParentOu: string;
  /** Distribution group shared by every branch of the network. */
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

/**
 * Ref No prefix -> office code.
 * NOTE: "ITUPLD" maps to "PLD", which has no registry entry yet, so such
 * requests are rejected with UNKNOWN_BRANCH until the branch is added above.
 */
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

/** Longest prefix first, so that a shorter prefix can never shadow a longer one. */
const SORTED_PREFIXES: readonly string[] = Object.keys(
  PREFIX_TO_OFFICE_MAP,
).sort((a, b) => b.length - a.length);

// ============================================================================
// Escaping & Quoting Helpers
// ============================================================================

/**
 * Renders a value as a PowerShell single-quoted string literal.
 *
 * Single-quoted literals are never expanded by PowerShell, so `$`, backticks
 * and `$(...)` are inert. Only the quote characters need handling. PowerShell
 * treats typographic single quotes (U+2018/2019/201A/201B) as quotes too, so
 * they are doubled as well. Control characters (e.g., line breaks) are
 * replaced with a space to keep every value on a single line.
 */
export function toPowerShellLiteral(value: unknown): string {
  const text = value == null ? "" : String(value);
  const singleLine = text.replace(/[\u0000-\u001F\u007F]+/g, " ");
  const escaped = singleLine.replace(
    /['\u2018\u2019\u201A\u201B]/g,
    (quote) => quote + quote,
  );
  return `'${escaped}'`;
}

/** Escapes a value for use inside an LDAP search filter (RFC 4515). */
export function escapeLdapFilterValue(value: string): string {
  return value.replace(
    /[\\*()\u0000]/g,
    (char) => `\\${char.charCodeAt(0).toString(16).padStart(2, "0")}`,
  );
}

/** Escapes a value for use as an RDN value inside a distinguished name (RFC 4514). */
export function escapeDnValue(value: string): string {
  return value
    .replace(/[,+"\\<>;=]/g, "\\$&")
    .replace(/^[ #]/, "\\$&")
    .replace(/ $/, "\\ ");
}

/** Converts "DC=g5,DC=local" into "g5.local". */
function dnToDnsDomain(dn: string): string {
  return dn
    .split(",")
    .map((part) => part.trim())
    .filter((part) => /^DC=/i.test(part))
    .map((part) => part.slice(3))
    .join(".");
}

// ============================================================================
// Name & Input Helpers
// ============================================================================

/**
 * Honorific titles (case-insensitive). Alternation order matters only for
 * readability: the terminator below forces a backtrack when needed
 * (e.g. "Mr" fails on "Mrs.Ann" and the engine retries with "Mrs").
 */
const TITLE_WORDS = String.raw`(?:Adjunct|Clinical|Acting|Visiting|Honorary|Assoc(?:iate)?\.?\s*Prof(?:essor)?|Asst(?:istant)?\.?\s*Prof(?:essor)?|Prof(?:essor)?|Doctor|Dr|Mr|Mrs|Ms|Miss|Khun|Pol\.?\s*(?:Gen|Lt|Col|Maj)?|Gen|Col|Capt|Lt)`;

/**
 * A title must be followed by a dot (with or without trailing spaces) or by
 * whitespace. This supports both "Dr. Name" / "Dr Name" and the glued form
 * "Dr.Name", while never stripping real names such as "Drew" or "Missy".
 */
const NAME_PREFIX_PATTERN = new RegExp(`^${TITLE_WORDS}(?:\\.|\\s)+`, "i");

const NAME_SUFFIX_PATTERN =
  /(?:[\s,.]+(?:M\.?\s*D\.?|Ph\.?\s*D\.?|M\.?\s*S\.?|Dr\.?))+\s*$/i;

/**
 * Removes honorific prefixes and professional suffixes.
 * Supports multiple consecutive prefixes and suffixes.
 */
export function cleanDoctorName(rawName: string): string {
  let name = (rawName ?? "").trim();

  if (!name) return "";

  // Remove consecutive prefixes
  let previous: string;

  do {
    previous = name;
    name = name
      .replace(/^[\s,.]+/, "")
      .replace(NAME_PREFIX_PATTERN, "")
      .trim();
  } while (name !== previous);

  // Remove consecutive professional suffixes
  do {
    previous = name;
    name = name.replace(NAME_SUFFIX_PATTERN, "").trim();
  } while (name !== previous);

  return name.replace(/^[\s,.]+|[\s,.]+$/g, "").trim();
}

/**
 * Normalises a name to Title Case.
 */
export function toTitleCase(str: string): string {
  const trimmed = str?.trim();
  if (!trimmed) return "";

  return trimmed
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(
      /(^|[\s'\u2019-])(\p{L})/gu,
      (_match, separator: string, letter: string) => {
        return separator + letter.toUpperCase();
      },
    );
}

/**
 * Splits a display name at the first space.
 */
export function splitFirstLastName(displayName: string): {
  firstName: string;
  lastName: string;
} {
  const trimmed = displayName.trim();
  const firstSpaceIndex = trimmed.indexOf(" ");

  if (firstSpaceIndex === -1) {
    return { firstName: trimmed, lastName: "" };
  }

  return {
    firstName: trimmed.substring(0, firstSpaceIndex).trim(),
    lastName: trimmed.substring(firstSpaceIndex + 1).trim(),
  };
}

/** Characters Active Directory rejects in sAMAccountName. */
const SAM_ACCOUNT_NAME_FORBIDDEN = /["\/\\[\]:;|=,+*?<>\u0000-\u001F]/;
const SAM_ACCOUNT_NAME_MAX_LENGTH = 20;

/** Throws when `username` cannot be used as an AD sAMAccountName. */
export function assertValidSamAccountName(username: string): void {
  const value = (username ?? "").trim();

  if (!value) {
    throw new ProvisioningError(
      "INVALID_USERNAME",
      "Username must not be empty.",
    );
  }

  if (value.length > SAM_ACCOUNT_NAME_MAX_LENGTH) {
    throw new ProvisioningError(
      "INVALID_USERNAME",
      `Username "${value}" exceeds ${SAM_ACCOUNT_NAME_MAX_LENGTH} characters (sAMAccountName limit).`,
    );
  }

  if (SAM_ACCOUNT_NAME_FORBIDDEN.test(value) || value.endsWith(".")) {
    throw new ProvisioningError(
      "INVALID_USERNAME",
      `Username "${value}" contains characters that are not allowed in sAMAccountName.`,
    );
  }
}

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
function normalizeText(value: unknown): string {
  return value == null
    ? ""
    : String(value)
        .replace(/[\u0000-\u001F\u007F]+/g, " ")
        .trim();
}

/** Normalises an optional field, returning the missing-value placeholder when empty/000/-. */
function sanitizeOptionalValue(value: unknown): string {
  const text = normalizeText(value);
  if (!text || isMissingOrNoData(text)) {
    return MISSING_VALUE_PLACEHOLDER ?? "";
  }
  return text;
}

/** Reads a record field, applying the optional missing-value placeholder. */
function readRecordField(record: AdUserRecord, field: string): string {
  const rec = record as Record<string, unknown>;
  return sanitizeOptionalValue(rec[field]);
}

/** Merges group lists, trimming and removing blanks and duplicates (order preserved). */
function collectGroups(...lists: ReadonlyArray<readonly string[]>): string[] {
  const groups = new Set<string>();
  for (const name of lists.flat()) {
    const trimmed = name?.trim();
    if (trimmed) groups.add(trimmed);
  }
  return [...groups];
}

// ============================================================================
// Branch & Policy Resolution
// ============================================================================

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
        `Cannot resolve branch for ITUPPCL single hospital (Ref No: "${refNo ?? ""}", office: "${officeFallback ?? ""}", hospital code: "${only.code || "-"}").`,
      );
    }
    return branch;
  }

  // > 1 hospitals selected: Office is always "PPG".
  // If any selected hospital is Paolo, provision on the Paolo side;
  // otherwise (all Phyathai, or Phyathai + PTP), provision in phyathai.com.
  const hasPaolo = selected.some((h) => {
    if (h.hospitalGroup === "paolo") return true;
    const branch = h.code ? findBranch(h.code) : undefined;
    return branch?.network === "PAOLO";
  });

  return hasPaolo ? PPG_PAOLO_BRANCH : BRANCH_REGISTRY.PPG!;
}

/**
 * Resolves the branch from the Ref No prefix, falling back to the office text.
 * For `ITUPPCL` requests, resolves dynamically from the selected hospitals:
 * - 1 hospital: uses that hospital's site metadata and officeCode
 * - > 1 hospitals: uses Office "PPG" on Paolo (if any Paolo hospital is selected) or Phyathai
 *
 * @throws {ProvisioningError} `UNKNOWN_BRANCH` if no registry entry matches.
 *         Failing fast is deliberate: silently generating a script for the
 *         wrong domain or an empty OU is worse than refusing.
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
      `Cannot resolve branch (Ref No: "${refNo ?? ""}", office: "${officeFallback ?? ""}", resolved code: "${officeCode || "-"}").`,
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

// ============================================================================
// Shared User Model
// ============================================================================

/** Sanitised, normalised attributes shared by every script generator. */
interface UserAttributes {
  samAccountName: string;
  displayName: string;
  givenName: string;
  surname: string;
  department: string;
  description: string;
  title: string;
  employeeId: string;
  employeeNumber: string;
  office: string;
  company: string;
}

function buildUserAttributes(
  params: AdScriptParams,
  branch: BranchMetadata,
): UserAttributes {
  const { record, username, displayName, department, password } = params;

  assertValidSamAccountName(username);
  if (!password) {
    throw new ProvisioningError(
      "INVALID_PASSWORD",
      "Initial password must not be empty.",
    );
  }

  const cleanedDisplayName = cleanDoctorName(normalizeText(displayName));
  const fullName = isMissingOrNoData(cleanedDisplayName)
    ? ""
    : toTitleCase(cleanedDisplayName);
  if (!fullName) {
    throw new ProvisioningError(
      "INVALID_DISPLAY_NAME",
      "Display name is empty after cleaning.",
    );
  }
  const { firstName, lastName } = splitFirstLastName(fullName);

  return {
    samAccountName: username.trim(),
    displayName: fullName,
    givenName: firstName,
    surname: lastName,
    department: sanitizeOptionalValue(department),
    description: readRecordField(record, RECORD_FIELD.NAME_TH),
    title: readRecordField(record, RECORD_FIELD.JOB_TITLE),
    employeeId: readRecordField(record, RECORD_FIELD.EMPLOYEE_ID),
    employeeNumber: readRecordField(record, RECORD_FIELD.CITIZEN_ID),
    office: branch.officeCode,
    company: branch.emailDomain,
  };
}

// ============================================================================
// PowerShell Rendering Helpers
// ============================================================================

/** A hashtable entry: key plus an already-rendered PowerShell expression. */
type PsEntry = readonly [key: string, expression: string];

/** Returns a one-element entry list for a non-empty string, otherwise nothing. */
function optionalEntry(key: string, value: string): PsEntry[] {
  return value ? [[key, toPowerShellLiteral(value)]] : [];
}

function renderHashtable(
  variableName: string,
  entries: readonly PsEntry[],
): string {
  const width = Math.max(...entries.map(([key]) => key.length));
  const rows = entries.map(
    ([key, expression]) => `    ${key.padEnd(width)} = ${expression}`,
  );
  return [`$${variableName} = @{`, ...rows, "}"].join("\n");
}

// ============================================================================
// Script Generators
// ============================================================================

/**
 * Generates a user-provisioning script for the ActiveDirectory module
 * (`New-ADUser` + `Add-ADGroupMember`). Parameters are passed via splatting,
 * which avoids fragile backtick line-continuations.
 *
 * @throws {ProvisioningError} when the branch, username, name or password is invalid.
 */
export function generateAdScript(params: AdScriptParams): string {
  const {
    record,
    password,
    memberOf = [],
    forcePasswordChange = true,
  } = params;

  const branch = resolveBranchMetadataForRecord(record);
  const user = buildUserAttributes(params, branch);

  const groups = collectGroups(
    shouldAssignProxyGroup(record) ? [PROXY_GROUP_NAME] : [],
    memberOf,
  );

  const entries: PsEntry[] = [
    ["Name", toPowerShellLiteral(user.displayName)],
    ["SamAccountName", toPowerShellLiteral(user.samAccountName)],
    [
      "UserPrincipalName",
      toPowerShellLiteral(`${user.samAccountName}@${branch.adDomain}`),
    ],
    ["DisplayName", toPowerShellLiteral(user.displayName)],
    ...optionalEntry("GivenName", user.givenName),
    ...optionalEntry("Surname", user.surname),
    ...optionalEntry("Department", user.department),
    ...optionalEntry("Description", user.description),
    ...optionalEntry("Title", user.title),
    ...optionalEntry("EmployeeID", user.employeeId),
    ...optionalEntry("EmployeeNumber", user.employeeNumber),
    ["Office", toPowerShellLiteral(user.office)],
    ["Company", toPowerShellLiteral(user.office)],
    [
      "AccountPassword",
      `(ConvertTo-SecureString -String ${toPowerShellLiteral(password)} -AsPlainText -Force)`,
    ],
    ["Enabled", "$true"],
    ["ChangePasswordAtLogon", forcePasswordChange ? "$true" : "$false"],
    ["Path", toPowerShellLiteral(branch.targetAdOu)],
  ];

  const memberships = groups.map((group) =>
    [
      "        try {",
      `            Add-ADGroupMember -Identity ${toPowerShellLiteral(group)} -Members ${toPowerShellLiteral(user.samAccountName)} -ErrorAction Stop`,
      "        } catch {",
      `            $failedGroups += ${toPowerShellLiteral(group)}`,
      "        }",
    ].join("\n"),
  );

  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "",
    "$userCreated = $false",
    "$failedGroups = @()",
    "",
    "$result = [ordered]@{",
    "    status = 'Failed'",
    "    message = 'Failed to create user account.'",
    `    username = ${toPowerShellLiteral(user.samAccountName)}`,
    "    failedGroups = @()",
    "}",
    "",
    "try {",
    renderHashtable("userParams", entries)
      .split("\n")
      .map((line) => `    ${line}`)
      .join("\n"),
    "",
    "    New-ADUser @userParams -ErrorAction Stop",
    "    $userCreated = $true",
    "} catch {",
    "    $result.status = 'Failed'",
    "    $result.message = 'Failed to create user account. Please check the provided information and permissions.'",
    "}",
    "",
    "if ($userCreated) {",
    ...(memberships.length > 0
      ? [
          "    try {",
          ...memberships,
          "    } catch {",
          "        $result.status = 'PartialSuccess'",
          "        $result.message = 'User account was created, but group assignment could not be completed.'",
          "    }",
          "",
        ]
      : []),
    "    $result.failedGroups = @($failedGroups)",
    "",
    "    if ($result.status -ne 'PartialSuccess') {",
    "        if ($failedGroups.Count -gt 0) {",
    "            $result.status = 'PartialSuccess'",
    "            $result.message = 'User account was created, but some group assignments failed.'",
    "        } else {",
    "            $result.status = 'Success'",
    "            $result.message = 'User account created successfully.'",
    "        }",
    "    }",
    "}",
    "",
    "$outputColor = switch ($result.status) {",
    "    'Success'        { 'Green' }",
    "    'PartialSuccess' { 'Yellow' }",
    "    default          { 'Red' }",
    "}",
    "Write-Host ($result | ConvertTo-Json -Compress -Depth 3) -ForegroundColor $outputColor",
  ].join("\n");
}

/**
 * Generates an ADSI (LDAP) user-provisioning script for the Exchange forest.
 * Talks to LDAP directly and therefore does not depend on ADWS (TCP 9389).
 *
 * @throws {ProvisioningError} when the branch, username, name or password is invalid.
 */
export function generateEmailScript(params: EmailScriptParams): string {
  const {
    record,
    password,
    memberOf = [],
    domainController = EXCHANGE_DOMAIN_CONTROLLER,
    rootDn = EXCHANGE_ROOT_DN,
  } = params;

  const branch = resolveBranchMetadataForRecord(record);
  const vpn = isVpnRequest(record);
  const targetOu = vpn
    ? `OU=${branch.network === "PAOLO" ? "PAOLO" : "PHYATHAI"},${rootDn}`
    : branch.targetEmailOu;
  const user = buildUserAttributes(params, branch);
  const groups = vpn ? [] : collectGroups(branch.defaultGroups, memberOf);
  const lit = toPowerShellLiteral;

  const attributes: ReadonlyArray<readonly [string, string]> = [
    ["sAMAccountName", user.samAccountName],
    ["userPrincipalName", `${user.samAccountName}@${dnToDnsDomain(rootDn)}`],
    ["displayName", user.displayName],
    ["givenName", user.givenName],
    ["sn", user.surname],
    ["department", user.department],
    ["description", user.description],
    ["title", user.title],
    ["employeeID", user.employeeId],
    ["employeeNumber", user.employeeNumber],
    ["physicalDeliveryOfficeName", user.office],
    ["company", user.company],
  ];
  const putCommands = attributes
    .filter(([, value]) => value !== "")
    .map(([name, value]) => `$user.Put(${lit(name)}, ${lit(value)})`);

  const groupEntries = groups
    .map(
      (group) =>
        `    @{ Name = ${lit(group)}; Filter = ${lit(
          `(&(objectCategory=group)(sAMAccountName=${escapeLdapFilterValue(group)}))`,
        )} }`,
    )
    .join(",\n");

  const createUser = [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "",
    `$dc     = ${lit(domainController)}`,
    `$rootDn = ${lit(rootDn)}`,
    `$ouDn   = ${lit(targetOu)}`,
    "",
    "$userCreated = $false",
    "$configFailed = $false",
    "$groupError = $false",
    "$failedGroups = @()",
    "",
    "$result = [ordered]@{",
    "    status = 'Failed'",
    "    message = 'Failed to create user account.'",
    `    username = ${lit(user.samAccountName)}`,
    "    failedGroups = @()",
    "}",
    "",
    "try {",
    "    # Create the user object in the target OU.",
    '    $ou = [ADSI]"LDAP://$dc/$ouDn"',
    `    $user = $ou.Create('user', ${lit(`CN=${escapeDnValue(user.displayName)}`)})`,
    "",
    ...putCommands.map((command) => `    ${command}`),
    "",
    "    $user.SetInfo()",
    "    $userCreated = $true",
    "",
    "    # Set the initial password and configure the account.",
    `    $user.SetPassword(${lit(password)})`,
    "    $user.Put('userAccountControl', 512)",
    "    $user.Put('pwdLastSet', -1)",
    "    $user.SetInfo()",
    "",
    "} catch {",
    "    if ($userCreated) {",
    "        $configFailed = $true",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created but could not be fully configured.'",
    "    } else {",
    "        $result.status = 'Failed'",
    "        $result.message = 'Failed to create user account. Please check the provided information and permissions.'",
    "    }",
    "}",
    "",
    "if ($userCreated) {",
    "    try {",
    "        $groupEntries = @(",
    ...(groups.length > 0 ? [groupEntries] : []),
    "        )",
    "",
    "        # Add the user to the requested groups.",
    "        foreach ($entry in $groupEntries) {",
    "            $searcher = $null",
    "            try {",
    "                $searcher = [adsisearcher]$entry.Filter",
    '                $searcher.SearchRoot = [ADSI]"LDAP://$dc/$rootDn"',
    "                $group = $searcher.FindOne()",
    "",
    "                if (-not $group) {",
    "                    $failedGroups += $entry.Name",
    "                    continue",
    "                }",
    "",
    "                ([ADSI]$group.Path).Add($user.Path)",
    "            } catch {",
    "                $failedGroups += $entry.Name",
    "            } finally {",
    "                if ($searcher) {",
    "                    $searcher.Dispose()",
    "                    $searcher = $null",
    "                }",
    "            }",
    "        }",
    "    } catch {",
    "        $groupError = $true",
    "    }",
    "",
    "    $result.failedGroups = @($failedGroups)",
    "",
    "    if ($configFailed -and $failedGroups.Count -gt 0) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but configuration and some group assignments failed.'",
    "    } elseif ($configFailed) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created but could not be fully configured.'",
    "    } elseif ($groupError) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but group assignment could not be completed.'",
    "    } elseif ($failedGroups.Count -gt 0) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but some group assignments failed.'",
    "    } else {",
    "        $result.status = 'Success'",
    "        $result.message = 'User account created successfully.'",
    "    }",
    "}",
    "",
    "$outputColor = switch ($result.status) {",
    "    'Success'        { 'Green' }",
    "    'PartialSuccess' { 'Yellow' }",
    "    default          { 'Red' }",
    "}",
    "Write-Host ($result | ConvertTo-Json -Compress -Depth 3) -ForegroundColor $outputColor",
  ].join("\n");

  return createUser;
}

/**
 * Generates the Exchange Hybrid command that links an on-prem AD user to a
 * mailbox in Exchange Online.
 *
 * @throws {ProvisioningError} when the username is invalid.
 */
export function generateExchangeHybridScript(
  username: string,
  routingDomain: string = EXCHANGE_ROUTING_DOMAIN,
  accountDomain: string = EXCHANGE_ACCOUNT_DOMAIN,
): string {
  assertValidSamAccountName(username);
  const user = username.trim();

  const identity = `${accountDomain.trim()}\\${user}`;
  const routingAddress = `${user}@${routingDomain.trim()}`;

  return `Enable-RemoteMailbox -Identity ${toPowerShellLiteral(identity)} -RemoteRoutingAddress ${toPowerShellLiteral(routingAddress)}`;
}
