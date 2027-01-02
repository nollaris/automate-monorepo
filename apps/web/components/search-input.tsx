"use client";

import React from "react";
import { Search, X } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";
import { cn } from "@repo/ui/lib/utils";

export interface SearchInputProps extends Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "value" | "onChange"
> {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
  shortcutHint?: string;
  containerClassName?: string;
}

/**
 * Search field built on InputGroup with a leading icon, clear button,
 * and optional keyboard shortcut hint when empty.
 */
export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onChange,
      onClear,
      clearLabel = "ล้างคำค้นหา",
      shortcutHint,
      containerClassName,
      type = "search",
      ...props
    },
    ref,
  ) => {
    const handleClear = () => {
      if (onClear) {
        onClear();
      } else {
        onChange("");
      }
    };

    return (
      <InputGroup className={cn("w-full sm:w-64", containerClassName)}>
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        <InputGroupInput
          ref={ref}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          {...props}
        />
        {value ? (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={handleClear}
              aria-label={clearLabel}
            >
              <X />
            </InputGroupButton>
          </InputGroupAddon>
        ) : shortcutHint ? (
          <InputGroupAddon align="inline-end" className="hidden sm:flex">
            <kbd className="pointer-events-none inline-flex h-5 select-none items-center rounded border border-border bg-muted px-1.5 font-mono text-xs font-medium text-muted-foreground">
              {shortcutHint}
            </kbd>
          </InputGroupAddon>
        ) : null}
      </InputGroup>
    );
  },
);

SearchInput.displayName = "SearchInput";
