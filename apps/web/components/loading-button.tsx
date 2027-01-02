"use client";

import React from "react";
import { cn } from "@repo/ui/lib/utils";
import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";

export interface LoadingButtonProps extends React.ComponentProps<
  typeof Button
> {
  isLoading?: boolean;
  loadingText?: string;
  tone?: "done";
}

/**
 * Thin wrapper around shadcn/ui Button + Spinner for async submit and action buttons.
 */
export function LoadingButton({
  isLoading = false,
  loadingText,
  tone,
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  return (
    <Button
      disabled={disabled || isLoading}
      className={cn(
        tone === "done" &&
          "border-status-done bg-status-done text-white hover:bg-status-done/90 dark:text-background",
        className,
      )}
      {...props}
    >
      {isLoading ? (
        <>
          <Spinner className="size-3.5" />
          <span>{loadingText || "กำลังดำเนินการ..."}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
