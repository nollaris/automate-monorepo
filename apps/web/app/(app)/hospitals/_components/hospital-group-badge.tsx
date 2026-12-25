import { cn } from "@repo/ui/lib/utils";
import { getGroupLabel, getGroupStyle } from "../_lib/hospital-meta";

interface HospitalGroupBadgeProps {
  group: string;
  className?: string;
}

export function HospitalGroupBadge({
  group,
  className,
}: HospitalGroupBadgeProps) {
  const style = getGroupStyle(group);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        style.badge,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", style.dot)}
      />
      <span>{getGroupLabel(group)}</span>
    </span>
  );
}
