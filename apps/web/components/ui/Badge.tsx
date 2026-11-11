import React from "react";

export interface BadgeProps {
  variant?:
    "success" | "warning" | "info" | "danger" | "neutral" | "cobalt" | "violet";
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = "neutral",
  children,
  className = "",
  icon,
  dot = false,
}) => {
  const variantStyles = {
    success:
      "bg-[#edf8f3] text-[#1f8f5f] border-[#1f8f5f]/30 dark:bg-[#142a22] dark:text-[#38c187] dark:border-[#1f8f5f]/40",
    warning:
      "bg-[#fdf6ea] text-[#d98a00] border-[#d98a00]/30 dark:bg-[#2b2210] dark:text-[#f5ad2b] dark:border-[#d98a00]/40",
    info: "bg-[#eff3fe] text-[#2f5bea] border-[#2f5bea]/30 dark:bg-[#1e2844] dark:text-[#7ba1ff] dark:border-[#2f5bea]/40",
    cobalt:
      "bg-[#eff3fe] text-[#2f5bea] border-[#2f5bea]/30 dark:bg-[#1e2844] dark:text-[#7ba1ff] dark:border-[#2f5bea]/40",
    violet:
      "bg-[#f5f0fc] text-[#7a4fd6] border-[#7a4fd6]/30 dark:bg-[#261f3d] dark:text-[#aa8bf5] dark:border-[#7a4fd6]/40",
    danger:
      "bg-[#fef2f2] text-[#dc2626] border-[#dc2626]/30 dark:bg-[#2e1313] dark:text-[#f87171] dark:border-[#dc2626]/40",
    neutral:
      "bg-[#eeeee9] text-[#667085] border-[#e2e2dc] dark:bg-[#202735] dark:text-[#94a3b8] dark:border-[#283244]",
  }[variant];

  const dotColors = {
    success: "bg-[#1f8f5f]",
    warning: "bg-[#d98a00]",
    info: "bg-[#2f5bea]",
    cobalt: "bg-[#2f5bea]",
    violet: "bg-[#7a4fd6]",
    danger: "bg-[#dc2626]",
    neutral: "bg-[#667085]",
  }[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium tracking-tight border ${variantStyles} ${className}`}
    >
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full ${dotColors} shrink-0`} />
      )}
      {icon && (
        <span className="inline-flex items-center shrink-0">{icon}</span>
      )}
      {children}
    </span>
  );
};
