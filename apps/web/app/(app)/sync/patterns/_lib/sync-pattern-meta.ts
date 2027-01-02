import type {
  SyncPatternMatchMode,
  SyncPatternType,
} from "@/lib/api/sync-patterns";

export interface PatternTypeMeta {
  value: SyncPatternType;
  label: string;
  description: string;
  required: boolean;
  targetKind: "none" | "request_type" | "infra_system" | "stop_word" | "text";
  targetLabel?: string;
}

export const PATTERN_TYPE_META: readonly PatternTypeMeta[] = [
  {
    value: "ref_no_allow",
    label: "กรอง Ref No ที่อนุญาต",
    description: "ใช้คัดกรองเอกสารที่อนุญาตให้ sync และอัปโหลด PDF",
    required: true,
    targetKind: "none",
  },
  {
    value: "ref_no_extract",
    label: "ดึงเลข Ref No",
    description: "รูปแบบสำหรับค้นหา Ref No จากตารางพอร์ทัลและ HTML",
    required: true,
    targetKind: "none",
  },
  {
    value: "block_marker",
    label: "ตรวจจับหน้า Block",
    description: "ข้อความตรวจจับ Cloudflare challenge หรือ access denied",
    required: true,
    targetKind: "none",
  },
  {
    value: "request_type",
    label: "ประเภทคำขอ",
    description: "จับคู่ข้อความ/regex กับประเภทคำขอมาตรฐานในระบบ",
    required: true,
    targetKind: "request_type",
    targetLabel: "ประเภทคำขอปลายทาง",
  },
  {
    value: "infra_system",
    label: "ระบบ INFRA",
    description: "จับคู่ชื่อระบบจากพอร์ทัลกับคอลัมน์ INFRA มาตรฐาน",
    required: true,
    targetKind: "infra_system",
    targetLabel: "ระบบ INFRA ปลายทาง",
  },
  {
    value: "hospital_checkbox_prefix",
    label: "Prefix Checkbox โรงพยาบาล",
    description: "คำนำหน้าชื่อ checkbox โรงพยาบาลใน JsonForm",
    required: true,
    targetKind: "none",
  },
  {
    value: "thai_name_prefix",
    label: "คำนำหน้าชื่อภาษาไทย",
    description: "ใช้สร้าง regex แยกชื่อภาษาไทยจาก Printable HTML",
    required: false,
    targetKind: "none",
  },
  {
    value: "html_stop_word",
    label: "Stop Words ตัดข้อความ HTML",
    description: "คำที่หยุดตัดข้อความใน fallback Printable HTML",
    required: false,
    targetKind: "stop_word",
    targetLabel: "ขอบเขตการใช้",
  },
  {
    value: "hospital_name_prefix",
    label: "คำนำหน้าชื่อโรงพยาบาล",
    description: "ใช้สร้าง variant และตัดคำนำหน้าชื่อโรงพยาบาล (เช่น รพ. / โรงพยาบาล)",
    required: true,
    targetKind: "none",
  },
  {
    value: "adscript_multisite_prefix",
    label: "Prefix หลายไซต์ (AdScript)",
    description: "รหัสคำขอที่ครอบคลุมหลายโรงพยาบาลสำหรับสร้างสคริปต์ AD/Email",
    required: false,
    targetKind: "text",
    targetLabel: "Office Code ปลายทาง",
  },
];

const PATTERN_TYPE_MAP = new Map<string, PatternTypeMeta>(
  PATTERN_TYPE_META.map((item) => [item.value, item]),
);

export function getPatternTypeMeta(
  patternType: string,
): PatternTypeMeta | undefined {
  return PATTERN_TYPE_MAP.get(patternType);
}

export function getPatternTypeLabel(patternType: string): string {
  return PATTERN_TYPE_MAP.get(patternType)?.label ?? patternType;
}

export const MATCH_MODE_OPTIONS: ReadonlyArray<{
  value: SyncPatternMatchMode;
  label: string;
}> = [
  { value: "prefix", label: "ขึ้นต้นด้วย (prefix)" },
  { value: "contains", label: "มีคำว่า (contains)" },
  { value: "exact", label: "ตรงทั้งหมด (exact)" },
  { value: "regex", label: "Regex" },
];

export const REQUEST_TYPE_TARGET_OPTIONS: readonly string[] = [
  "ขอ Username",
  "ขอ Reset Password",
  "ขอเพิ่ม/เปลี่ยนสิทธิ์",
  "ขอยกเลิกผู้ใช้",
];

export const INFRA_SYSTEM_TARGET_OPTIONS: readonly string[] = [
  "Domain Phyathai (AD)",
  "E-mail (มีค่าใช้จ่าย)",
  "External Web App",
  "Internet",
  "VPN (เฉพาะรังสีแพทย์)",
];

export const STOP_WORD_SCOPE_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: "general", label: "ทั่วไป (general)" },
  { value: "name_th", label: "ชื่อไทย (name_th)" },
  { value: "name_en", label: "ชื่ออังกฤษ (name_en)" },
];

export function isRequiredPatternType(patternType: string): boolean {
  return Boolean(PATTERN_TYPE_MAP.get(patternType)?.required);
}
