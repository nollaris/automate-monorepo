export interface User {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'operator' | 'audit';
  must_change_password: boolean;
  avatar_url?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface RequestRecord {
  id?: number;
  'Ref No': string;
  'ประเภทการขอ'?: string;
  'ชื่อผู้ขอ (ภาษาไทย)'?: string;
  'ชื่อผู้ขอ (ภาษาอังกฤษ)'?: string;
  'รหัสพนักงานผู้ขอ'?: string;
  'เลขที่บัตรประชาชน'?: string;
  'ตำแหน่ง'?: string;
  'สังกัด'?: string;
  'ฝ่าย'?: string;
  'แผนก'?: string;
  'Domain Phyathai (AD)'?: string;
  'E-mail (มีค่าใช้จ่าย)'?: string;
  'External Web App'?: string;
  'Internet'?: string;
  'VPN (เฉพาะรังสีแพทย์)'?: string;
  'ข้อมูลเพิ่มเติม'?: string;
  'โรงพยาบาล'?: string;
  status?: 'pending' | 'completed';
  created_at?: string;
  updated_at?: string;
}

export interface KpiStats {
  total: number;
  completed: number;
  pending: number;
  adCount: number;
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

