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
    case "cancelled":
      return "ยกเลิกแล้ว";
    case "error":
    case "failed":
      return "ล้มเหลว";
    default:
      return status || "ไม่ทราบสถานะ";
  }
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
