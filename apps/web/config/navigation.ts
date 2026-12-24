export const APP_NAME = "Automate Monorepo";

export function getSectionTitle(pathname: string): string {
  if (pathname === "/") return "แดชบอร์ด";
  if (pathname.startsWith("/requests")) return "คิวคำขอ";
  if (pathname.startsWith("/history")) return "ประวัติคำขอ";
  if (pathname.startsWith("/urgent")) return "งานเร่งด่วน";
  if (pathname.startsWith("/sync")) return "ซิงก์ข้อมูล";
  if (pathname.startsWith("/users")) return "จัดการผู้ใช้งาน";
  if (pathname.startsWith("/hospital")) return "โรงพยาบาล";
  if (pathname.startsWith("/logs")) return "บันทึกการใช้งาน";
  if (pathname.startsWith("/settings")) return "ตั้งค่าระบบ";
  return "หน้าหลัก";
}
