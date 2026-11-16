"use client";

import React from "react";
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

export interface AlertProps {
  type?: "success" | "error" | "warning" | "info";
  message: string;
  onClose?: () => void;
  className?: string;
}

export const Alert: React.FC<AlertProps> = ({
  type = "info",
  message,
  onClose,
  className = "",
}) => {
  if (!message) return null;

  const styles = {
    success:
      "bg-[#edf8f3] dark:bg-[#142a22] text-[#1f8f5f] dark:text-[#38c187] border-[#1f8f5f]/30 dark:border-[#1f8f5f]/40",
    error:
      "bg-[#fef2f2] dark:bg-[#2e1313] text-[#dc2626] dark:text-[#f87171] border-[#dc2626]/30 dark:border-[#dc2626]/40",
    warning:
      "bg-[#fdf6ea] dark:bg-[#2b2210] text-[#d98a00] dark:text-[#f5ad2b] border-[#d98a00]/30 dark:border-[#d98a00]/40",
    info: "bg-[#eff3fe] dark:bg-[#1e2844] text-[#2f5bea] dark:text-[#7ba1ff] border-[#2f5bea]/30 dark:border-[#2f5bea]/40",
  }[type];

  const IconComponent = {
    success: CheckCircle2,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  }[type];

  const iconColor = {
    success: "text-[#1f8f5f]",
    error: "text-[#dc2626]",
    warning: "text-[#d98a00]",
    info: "text-[#2f5bea]",
  }[type];

  return (
    <div
      className={`p-3 rounded-md text-xs border flex items-center justify-between ${styles} ${className}`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <IconComponent className={`w-4 h-4 shrink-0 ${iconColor}`} />
        <span className="font-medium truncate">{message}</span>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="w-6 h-6 rounded text-current hover:opacity-75 flex items-center justify-center transition shrink-0 ml-2 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
