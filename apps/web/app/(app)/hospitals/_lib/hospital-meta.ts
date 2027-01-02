import type { HospitalGroup } from "@/lib/api/hospitals";

export const GROUP_LABELS: Record<HospitalGroup, string> = {
  phyathai: "พญาไท",
  paolo: "เปาโล",
  prasit: "ประสิทธิ์",
  other: "อื่นๆ",
};

export const GROUP_OPTIONS: { value: HospitalGroup; label: string }[] = [
  { value: "phyathai", label: "พญาไท" },
  { value: "paolo", label: "เปาโล" },
  { value: "prasit", label: "ประสิทธิ์" },
  { value: "other", label: "อื่นๆ" },
];

export const GROUP_STYLES: Record<
  HospitalGroup,
  { dot: string; badge: string; activeChip: string }
> = {
  phyathai: {
    dot: "bg-blue-500",
    badge: "border-blue-500/20 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    activeChip:
      "border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  paolo: {
    dot: "bg-emerald-500",
    badge:
      "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    activeChip:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  prasit: {
    dot: "bg-amber-500",
    badge:
      "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    activeChip:
      "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  other: {
    dot: "bg-slate-400 dark:bg-slate-500",
    badge: "border-border bg-muted text-muted-foreground",
    activeChip: "border-foreground/25 bg-accent text-foreground",
  },
};

export function getGroupLabel(group: string): string {
  return GROUP_LABELS[group as HospitalGroup] ?? group;
}

export function getGroupStyle(group: string) {
  return GROUP_STYLES[group as HospitalGroup] ?? GROUP_STYLES.other;
}

const thaiDateTimeFormatter = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatThaiDateTime(value?: string | null): string {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return thaiDateTimeFormatter.format(date);
}
