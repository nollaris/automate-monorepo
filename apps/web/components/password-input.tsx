"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@repo/ui/components/input-group";

export interface PasswordInputProps extends Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "type"
> {
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  startIcon?: React.ReactNode;
  containerClassName?: string;
}

/**
 * Password field built on InputGroup with a built-in visibility toggle.
 * Supports both uncontrolled and controlled visibility (e.g., auto-reveal on generate).
 */
export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(
  (
    {
      visible: controlledVisible,
      onVisibleChange,
      startIcon,
      containerClassName,
      disabled,
      ...props
    },
    ref,
  ) => {
    const [internalVisible, setInternalVisible] = useState(false);
    const isControlled = controlledVisible !== undefined;
    const isVisible = isControlled ? controlledVisible : internalVisible;

    const toggleVisibility = () => {
      const next = !isVisible;
      if (!isControlled) setInternalVisible(next);
      onVisibleChange?.(next);
    };

    return (
      <InputGroup className={containerClassName}>
        {startIcon && <InputGroupAddon>{startIcon}</InputGroupAddon>}
        <InputGroupInput
          ref={ref}
          type={isVisible ? "text" : "password"}
          disabled={disabled}
          {...props}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            disabled={disabled}
            onClick={toggleVisibility}
            aria-label={isVisible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
            title={isVisible ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
          >
            {isVisible ? <EyeOff /> : <Eye />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    );
  },
);

PasswordInput.displayName = "PasswordInput";
