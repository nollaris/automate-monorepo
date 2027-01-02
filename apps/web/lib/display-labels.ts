export const ROLE_LABELS: Record<string, string> = {
  admin: "ผู้ดูแลระบบ",
  operator: "เจ้าหน้าที่",
  audit: "ผู้ตรวจสอบ",
};

export const ROLE_INITIALS: Record<string, string> = {
  admin: "ผด",
  operator: "จ",
  audit: "ต",
};

export function getRoleLabel(role?: string | null): string {
  if (!role) return "เจ้าหน้าที่";
  return ROLE_LABELS[role.toLowerCase()] ?? role;
}

export function getRoleInitial(role?: string | null): string {
  if (!role) return "จ";
  return ROLE_INITIALS[role.toLowerCase()] ?? role.slice(0, 2).toUpperCase();
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: "เข้าสู่ระบบ",
  AUTH_LOGIN_FAILED: "เข้าสู่ระบบไม่สำเร็จ",
  AUTH_LOGOUT: "ออกจากระบบ",
  AUTH_CHANGE_PASSWORD: "เปลี่ยนรหัสผ่าน",
  USER_CREATE: "สร้างผู้ใช้งาน",
  USER_UPDATE: "แก้ไขผู้ใช้งาน",
  USER_RESET_PASSWORD: "รีเซ็ตรหัสผ่านผู้ใช้งาน",
  USER_DELETE: "ลบผู้ใช้งาน",
  REQUEST_STATUS_UPDATE: "อัปเดตสถานะคำขอ",
  REQUEST_DELETE: "ลบคำขอ",
  DB_CLEAR_REQUESTS: "ล้างคำขอทั้งหมด",
  DB_CLEAR_LOGS: "ล้างบันทึกการใช้งาน",
  DB_CLEAR_SYNC_HISTORY: "ล้างประวัติการซิงก์",
  DB_RESET: "รีเซ็ตฐานข้อมูล",
  SYNC_STARTED: "เริ่มซิงก์ข้อมูล",
  SYNC_COMPLETED: "ซิงก์ข้อมูลสำเร็จ",
  SYNC_FAILED: "ซิงก์ข้อมูลล้มเหลว",
  SYNC_CANCELLED: "ยกเลิกการซิงก์ข้อมูล",
  SYNC_PATTERN_CREATE: "เพิ่มรูปแบบการซิงก์",
  SYNC_PATTERN_UPDATE: "แก้ไขรูปแบบการซิงก์",
  SYNC_PATTERN_DELETE: "ลบรูปแบบการซิงก์",
};

export function getAuditActionLabel(action?: string | null): string {
  if (!action) return "-";
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export const LOG_STATUS_LABELS: Record<string, string> = {
  success: "สำเร็จ",
  failed: "ล้มเหลว",
  error: "ผิดพลาด",
};

export function getLogStatusLabel(status?: string | null): string {
  if (!status) return "-";
  return LOG_STATUS_LABELS[status.toLowerCase()] ?? status;
}

export const REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: "รอดำเนินการ",
  in_progress: "กำลังดำเนินการ",
  completed: "เสร็จสิ้น",
  cancelled: "ยกเลิก",
};

export function getRequestStatusLabel(status?: string | null): string {
  if (!status) return "-";
  return REQUEST_STATUS_LABELS[status.toLowerCase()] ?? status;
}

export function getSyncScopeLabel(scope?: string | null): string {
  if (!scope || scope === "all") return "ทุกโรงพยาบาล";
  return scope;
}
