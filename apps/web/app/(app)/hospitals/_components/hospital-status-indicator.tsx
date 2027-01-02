import { StatusBadge } from "@/components/status-badge";

interface HospitalStatusIndicatorProps {
  isActive: boolean;
  className?: string;
}

export function HospitalStatusIndicator({
  isActive,
  className,
}: HospitalStatusIndicatorProps) {
  return (
    <StatusBadge
      tone={isActive ? "done" : "neutral"}
      size="xs"
      label={isActive ? "ใช้งานอยู่" : "ปิดใช้งาน"}
      className={className}
    />
  );
}
