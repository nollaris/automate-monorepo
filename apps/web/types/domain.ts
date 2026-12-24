export interface User {
  id: number;
  username: string;
  full_name: string;
  role: "admin" | "operator" | "audit";
  must_change_password: boolean;
  avatar_url?: string;
  is_active?: boolean;
  hospital_codes?: string[];
  hospitals?: RequestHospitalItem[];
  created_at?: string;
  updated_at?: string;
}

export interface RequestHospitalItem {
  code: string;
  name_th: string;
  hospital_group?: string;
}

export interface RequestAccountItem {
  code: string;
  display_name: string;
  is_requested: boolean;
  notes?: string | null;
}

export interface RequestStatusHistoryItem {
  from_status: string | null;
  to_status: string;
  changed_by?: number | null;
  changed_by_username?: string | null;
  changed_at: string;
  note?: string | null;
}

export interface RequestAuditTrailItem {
  id?: number;
  request_id?: number;
  ref_no: string;
  seq: number;
  action_by: string;
  action: string;
  status: string;
  comment: string;
  action_at: string;
  raw_data?: Record<string, unknown> | null;
  synced_at?: string | null;
}

export interface RequestAssigneeItem {
  user_id: number;
  username: string;
  full_name?: string;
  assignment_source: "auto" | "manual";
  assigned_at?: string;
}

export interface RequestRecord {
  id?: number;
  "Ref No": string;
  ประเภทการขอ?: string;
  "ชื่อผู้ขอ (ภาษาไทย)"?: string;
  "ชื่อผู้ขอ (ภาษาอังกฤษ)"?: string;
  รหัสพนักงานผู้ขอ?: string;
  เลขที่บัตรประชาชน?: string;
  citizen_id_last4?: string | null;
  ตำแหน่ง?: string;
  สังกัด?: string;
  ฝ่าย?: string;
  แผนก?: string;
  "Domain Phyathai (AD)"?: string;
  "E-mail (มีค่าใช้จ่าย)"?: string;
  "External Web App"?: string;
  Internet?: string;
  "VPN (เฉพาะรังสีแพทย์)"?: string;
  ข้อมูลเพิ่มเติม?: string;
  "ชื่อผู้เขียน (ภาษาไทย)"?: string;
  "ชื่อผู้เขียน (ภาษาอังกฤษ)"?: string;
  รหัสพนักงานผู้เขียน?: string;
  proxy_parse_warning?: string;
  โรงพยาบาล?: string;
  hospitals?: RequestHospitalItem[];
  accounts?: RequestAccountItem[];
  assignees?: RequestAssigneeItem[];
  status?: "pending" | "completed";
  completed_by?: number | null;
  completed_by_username?: string | null;
  completed_at?: string | null;
  manually_edited_fields?: string[];
  status_history?: RequestStatusHistoryItem[];
  created_at?: string;
  updated_at?: string;
}

export interface KpiStats {
  total: number;
  completed: number;
  pending: number;
  adCount?: number;
}

export interface RequestAccount {
  id?: number;
  ref_no: string;
  username: string;
  domain?: string;
  status?: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
}
