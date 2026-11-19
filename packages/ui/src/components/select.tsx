"use client";

import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../lib/utils";

export const Select = BaseSelect.Root;
export const SelectGroup = BaseSelect.Group;

export const SelectValue = React.forwardRef<
  HTMLSpanElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Value>
>(({ className, ...props }, ref) => (
  <BaseSelect.Value
    ref={ref}
    data-slot="select-value"
    className={cn("truncate", className)}
    {...props}
  />
));
SelectValue.displayName = "SelectValue";

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Trigger>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Trigger
    ref={ref}
    data-slot="select-trigger"
    className={cn(
      "inline-flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md border border-border bg-card dark:bg-background text-foreground hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors min-h-8",
      className,
    )}
    {...props}
  >
    {children}
    <BaseSelect.Icon className="text-muted-foreground shrink-0">
      <ChevronDown className="w-3.5 h-3.5" />
    </BaseSelect.Icon>
  </BaseSelect.Trigger>
));
SelectTrigger.displayName = "SelectTrigger";

export interface SelectContentProps
  extends React.ComponentPropsWithoutRef<typeof BaseSelect.Popup> {
  sideOffset?: number;
}

export const SelectContent = React.forwardRef<
  HTMLDivElement,
  SelectContentProps
>(({ className, children, sideOffset = 4, ...props }, ref) => (
  <BaseSelect.Portal>
    <BaseSelect.Positioner sideOffset={sideOffset} className="z-50">
      <BaseSelect.Popup
        ref={ref}
        data-slot="select-content"
        className={cn(
          "min-w-[var(--anchor-width)] max-h-64 overflow-y-auto rounded-md border border-border bg-popover text-popover-foreground shadow-lg p-1 text-xs focus:outline-none",
          className,
        )}
        {...props}
      >
        {children}
      </BaseSelect.Popup>
    </BaseSelect.Positioner>
  </BaseSelect.Portal>
));
SelectContent.displayName = "SelectContent";

export const SelectLabel = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.GroupLabel>
>(({ className, ...props }, ref) => (
  <BaseSelect.GroupLabel
    ref={ref}
    data-slot="select-label"
    className={cn(
      "px-2 py-1 text-[11px] font-medium text-muted-foreground",
      className,
    )}
    {...props}
  />
));
SelectLabel.displayName = "SelectLabel";

export const SelectItem = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof BaseSelect.Item>
>(({ className, children, ...props }, ref) => (
  <BaseSelect.Item
    ref={ref}
    data-slot="select-item"
    className={cn(
      "relative flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs text-foreground cursor-pointer select-none outline-none data-[highlighted]:bg-muted data-[selected]:font-medium data-[disabled]:opacity-50 data-[disabled]:pointer-events-none",
      className,
    )}
    {...props}
  >
    <BaseSelect.ItemText className="truncate">{children}</BaseSelect.ItemText>
    <BaseSelect.ItemIndicator className="text-primary shrink-0">
      <Check className="w-3.5 h-3.5" />
    </BaseSelect.ItemIndicator>
  </BaseSelect.Item>
));
SelectItem.displayName = "SelectItem";
