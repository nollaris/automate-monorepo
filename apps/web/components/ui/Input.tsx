import React from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  icon,
  className = "",
  id,
  ...props
}) => {
  const inputId =
    id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-medium text-[#1d2330] dark:text-[#f3f4f6] mb-1"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#667085] dark:text-[#94a3b8] text-xs">
            {icon}
          </div>
        )}
        <input
          id={inputId}
          className={`w-full ${icon ? "pl-8.5" : "pl-3"} pr-3 py-1.5 text-xs sm:text-sm rounded-md border ${
            error
              ? "border-[#dc2626] focus:border-[#dc2626] focus:ring-[#dc2626]/20"
              : "border-[#e2e2dc] dark:border-[#283244] focus:border-[#2f5bea] focus:ring-[#2f5bea]/20"
          } bg-white dark:bg-[#11151c] text-[#1d2330] dark:text-[#f3f4f6] placeholder-[#667085]/60 dark:placeholder-[#94a3b8]/50 focus:outline-none focus:ring-2 transition-colors ${className}`}
          {...props}
        />
      </div>
      {error && (
        <p className="mt-1 text-xs text-[#dc2626] font-medium">{error}</p>
      )}
    </div>
  );
};
