"use client";

import React from "react";
import { cn } from "@repo/ui/lib/utils";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

export interface FormFieldProps extends React.ComponentProps<typeof Input> {
  label?: React.ReactNode;
  error?: string;
  icon?: React.ReactNode;
  endAdornment?: React.ReactNode;
  containerClassName?: string;
}

/**
 * Composed Label + shadcn/ui Input wrapper supporting optional icon, adornment, and inline error.
 */
export const FormField = React.forwardRef<HTMLInputElement, FormFieldProps>(
  (
    {
      label,
      error,
      icon,
      endAdornment,
      containerClassName,
      className,
      id,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const fieldId = id || generatedId;
    const errorId = `${fieldId}-error`;
    const describedBy = error
      ? [props["aria-describedby"], errorId].filter(Boolean).join(" ")
      : props["aria-describedby"];

    const inputControl = (
      <div className="relative">
        {icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-muted-foreground">
            {icon}
          </div>
        )}
        <Input
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "bg-card dark:bg-background",
            icon && "pl-8",
            endAdornment && "pr-8",
            className,
          )}
          {...props}
        />
        {endAdornment && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2">
            {endAdornment}
          </div>
        )}
      </div>
    );

    if (!label && !error) {
      return inputControl;
    }

    return (
      <div className={cn("w-full space-y-1.5", containerClassName)}>
        {label && (
          <Label
            htmlFor={fieldId}
            className="text-xs font-medium text-foreground"
          >
            {label}
          </Label>
        )}
        {inputControl}
        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs font-medium text-destructive"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);

FormField.displayName = "FormField";
