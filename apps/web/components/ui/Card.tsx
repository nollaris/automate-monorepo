import React from "react";

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = "",
  title,
  subtitle,
  action,
}) => {
  return (
    <div
      className={`bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] ${className}`}
    >
      {(title || action) && (
        <div className="px-4 py-3 border-b border-[#e2e2dc] dark:border-[#283244] flex flex-wrap items-center justify-between gap-2.5">
          <div>
            {typeof title === "string" ? (
              <h3 className="text-xs sm:text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
                {title}
              </h3>
            ) : (
              title
            )}
            {subtitle &&
              (typeof subtitle === "string" ? (
                <p className="text-[11px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
                  {subtitle}
                </p>
              ) : (
                subtitle
              ))}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-4">{children}</div>
    </div>
  );
};
