import React from "react";

interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
}

/**
 * Provisioning Desk skeleton placeholder.
 * Uses subtle paper/graphite surface tones and respects prefers-reduced-motion.
 */
export function Skeleton({ className = "", ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`rounded bg-[#e8e8e2] dark:bg-[#222a3a] motion-safe:animate-pulse ${className}`}
      {...props}
    />
  );
}
