import React from "react";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?:
    "primary" | "secondary" | "outline" | "danger" | "ghost" | "success";
  size?: "xs" | "sm" | "md" | "lg";
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  className = "",
  disabled,
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-md transition-colors select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f5bea]/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none tracking-tight";

  const sizeStyles = {
    xs: "px-2 py-1 text-xs gap-1 h-7",
    sm: "px-2.5 py-1.5 text-xs gap-1.5 h-8",
    md: "px-3.5 py-2 text-xs sm:text-sm gap-2 h-9",
    lg: "px-4.5 py-2.5 text-sm sm:text-base gap-2.5 h-10",
  }[size];

  const variantStyles = {
    primary:
      "bg-[#2f5bea] hover:bg-[#2449bf] active:bg-[#1e3c9f] text-white border border-[#2f5bea] shadow-xs",
    secondary:
      "bg-[#eeeee9] hover:bg-[#e4e4dd] active:bg-[#d8d8d0] text-[#1d2330] border border-[#e2e2dc] dark:bg-[#202735] dark:hover:bg-[#283244] dark:text-[#f3f4f6] dark:border-[#283244]",
    outline:
      "bg-white hover:bg-[#f6f6f3] text-[#1d2330] border border-[#e2e2dc] dark:bg-[#181e28] dark:hover:bg-[#202735] dark:text-[#f3f4f6] dark:border-[#283244]",
    danger:
      "bg-[#dc2626] hover:bg-[#b91c1c] active:bg-[#991b1b] text-white border border-[#dc2626]",
    ghost:
      "bg-transparent hover:bg-[#eeeee9] text-[#667085] hover:text-[#1d2330] dark:text-[#94a3b8] dark:hover:bg-[#202735] dark:hover:text-[#f3f4f6] border border-transparent",
    success:
      "bg-[#1f8f5f] hover:bg-[#19754e] active:bg-[#145e3e] text-white border border-[#1f8f5f]",
  }[variant];

  return (
    <button
      className={`${baseStyles} ${sizeStyles} ${variantStyles} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>Processing...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
};
