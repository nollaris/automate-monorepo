"use client";

import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "../lib/utils";

export interface SwitchProps
  extends React.ComponentPropsWithoutRef<typeof BaseSwitch.Root> {
  size?: "sm" | "md";
}

export const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, size = "md", ...props }, ref) => {
    const isSm = size === "sm";
    return (
      <BaseSwitch.Root
        ref={ref}
        data-slot="switch"
        className={cn(
          "relative inline-flex shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-150 ease-in-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 disabled:cursor-not-allowed data-[checked]:bg-done bg-border",
          isSm ? "h-4 w-7" : "h-5 w-9",
          className,
        )}
        {...props}
      >
        <BaseSwitch.Thumb
          data-slot="switch-thumb"
          className={cn(
            "pointer-events-none inline-block rounded-full bg-white shadow-xs ring-0 transition-transform duration-150 ease-in-out translate-x-0.5",
            isSm
              ? "h-3 w-3 data-[checked]:translate-x-3"
              : "h-4 w-4 data-[checked]:translate-x-4",
          )}
        />
      </BaseSwitch.Root>
    );
  },
);

Switch.displayName = "Switch";
