"use client";

import * as React from "react";
import { Input as BaseInput } from "@base-ui/react/input";
import { cn } from "../lib/utils";

export interface InputProps
  extends React.ComponentPropsWithoutRef<typeof BaseInput> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, icon, id, ...props }, ref) => {
    const inputId =
      id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

    const inputEl = (
      <div className="relative">
        {icon && (
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-muted-foreground text-xs">
            {icon}
          </div>
        )}
        <BaseInput
          ref={ref}
          id={inputId}
          data-slot="input"
          aria-invalid={error ? true : undefined}
          className={cn(
            "w-full pr-3 py-1.5 text-xs sm:text-sm rounded-md border bg-card dark:bg-background text-foreground placeholder:text-muted-foreground/60 focus-visible:outline-none focus-visible:ring-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
            icon ? "pl-8.5" : "pl-3",
            error
              ? "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20"
              : "border-border focus-visible:border-primary focus-visible:ring-ring/20",
            className,
          )}
          {...props}
        />
      </div>
    );

    if (!label && !error) {
      return inputEl;
    }

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-foreground mb-1"
          >
            {label}
          </label>
        )}
        {inputEl}
        {error && (
          <p className="mt-1 text-xs text-destructive font-medium">{error}</p>
        )}
      </div>
    );
  },
);

Input.displayName = "Input";
