"use client";

import * as React from "react";
import { Progress as BaseProgress } from "@base-ui/react/progress";
import { cn } from "../lib/utils";

export interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof BaseProgress.Root> {
  indicatorClassName?: string;
}

export const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, indicatorClassName, value, ...props }, ref) => (
    <BaseProgress.Root
      ref={ref}
      value={value}
      data-slot="progress"
      className={cn(
        "relative h-1.5 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
      {...props}
    >
      <BaseProgress.Track className="h-full w-full">
        <BaseProgress.Indicator
          data-slot="progress-indicator"
          className={cn(
            "h-full bg-primary transition-all duration-300",
            indicatorClassName,
          )}
        />
      </BaseProgress.Track>
    </BaseProgress.Root>
  ),
);
Progress.displayName = "Progress";
