import { cn } from "@repo/ui/lib/utils";

interface HospitalStatusIndicatorProps {
  isActive: boolean;
  className?: string;
}

export function HospitalStatusIndicator({
  isActive,
  className,
}: HospitalStatusIndicatorProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs whitespace-nowrap",
        isActive
          ? "font-medium text-emerald-700 dark:text-emerald-300"
          : "text-muted-foreground",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          isActive ? "bg-emerald-500" : "bg-muted-foreground/50",
        )}
      />
      <span>{isActive ? "ใช้งานอยู่" : "ปิดใช้งาน"}</span>
    </span>
  );
}
