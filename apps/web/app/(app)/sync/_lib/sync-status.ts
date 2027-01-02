import type { SyncHistoryItem } from "@/lib/api/sync";

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}:${ss}`;
}

export function getStatusVariant(
  status: string,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status.toLowerCase()) {
    case "completed":
      return "secondary";
    case "running":
    case "queued":
      return "default";
    case "error":
    case "failed":
      return "destructive";
    default:
      return "outline";
  }
}

export function getStatusLabel(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "เสร็จสิ้น";
    case "running":
      return "กำลังทำงาน";
    case "queued":
      return "อยู่ในคิว";
    case "cancelled":
      return "ยกเลิกแล้ว";
    case "error":
    case "failed":
      return "ล้มเหลว";
    default:
      return status || "ไม่ทราบสถานะ";
  }
}

/**
 * Resolves the Thai display label for how a sync job was triggered.
 * Note: The backend endpoint POST /api/v1/settings/auto-sync/trigger currently
 * stores source="auto" even for manual clicks, while the scheduler always sets
 * triggered_by="auto-sync". Prefer triggered_by so UI labels stay accurate.
 */
export function getSyncSourceLabel(
  item: Pick<SyncHistoryItem, "source" | "triggered_by">,
): string {
  if (item.triggered_by?.trim().toLowerCase() === "auto-sync") {
    return "อัตโนมัติ";
  }
  if (item.source?.trim().toLowerCase() === "manual") {
    return "สั่งเอง";
  }
  if (item.triggered_by?.trim()) {
    return "สั่งเอง";
  }
  return item.source?.trim().toLowerCase() === "auto" ? "อัตโนมัติ" : "สั่งเอง";
}

export function getSyncErrorHint(message?: string | null): string {
  if (!message) {
    return "กรุณาลองกดซิงก์ใหม่อีกครั้ง หรือตรวจสอบการตั้งค่าบัญชีพอร์ทัล";
  }
  const lower = message.toLowerCase();
  if (
    /(auth|login|credential|password|username|unauthorized|forbidden|invalid user|401|403)/.test(
      lower,
    )
  ) {
    return "กรุณาตรวจสอบชื่อผู้ใช้และรหัสผ่านพอร์ทัลในหน้าตั้งค่า แล้วลองใหม่อีกครั้ง";
  }
  if (
    /(timeout|timed out|connection|network|econn|unreachable|502|503|504)/.test(
      lower,
    )
  ) {
    return "ระบบเชื่อมต่อพอร์ทัลไม่ได้ชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง";
  }
  if (
    /(duplicate|already running|already queued|in progress|409)/.test(lower)
  ) {
    return "มีงานซิงก์กำลังทำงานอยู่แล้ว กรุณารอให้งานปัจจุบันเสร็จสิ้นก่อน";
  }
  return "กรุณาตรวจสอบรายละเอียดงานซิงก์ หรือลองกดซิงก์ใหม่อีกครั้ง";
}

export function getSuccessFailureCounts(item: SyncHistoryItem): {
  success: number;
  failure: number;
} {
  const status = item.status.toLowerCase();
  if (status === "error" || status === "failed") {
    return { success: 0, failure: Math.max(1, item.records_count || 0) };
  }
  return { success: item.records_count ?? 0, failure: 0 };
}
