import * as React from "react";
import { cn } from "../lib/utils";

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn("rounded bg-muted motion-safe:animate-pulse", className)}
      {...props}
    />
  );
}
