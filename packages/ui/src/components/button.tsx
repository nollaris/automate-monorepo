"use client";

import * as React from "react";
import { Button as BaseButton } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "../lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center font-medium rounded-md transition-colors select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none tracking-tight shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary hover:bg-ad-blue-hover text-primary-foreground border border-primary shadow-xs",
        primary:
          "bg-primary hover:bg-ad-blue-hover text-primary-foreground border border-primary shadow-xs",
        secondary:
          "bg-secondary hover:bg-muted/80 text-secondary-foreground border border-border",
        outline:
          "bg-card hover:bg-muted text-foreground border border-border",
        destructive:
          "bg-destructive hover:bg-destructive/90 text-destructive-foreground border border-destructive",
        danger:
          "bg-destructive hover:bg-destructive/90 text-destructive-foreground border border-destructive",
        ghost:
          "bg-transparent hover:bg-muted text-muted-foreground hover:text-foreground border border-transparent",
        success:
          "bg-done hover:bg-done/90 text-white border border-done",
        link: "bg-transparent text-primary underline-offset-4 hover:underline border border-transparent",
      },
      size: {
        xs: "px-2 py-1 text-xs gap-1 h-7",
        sm: "px-2.5 py-1.5 text-xs gap-1.5 h-8",
        default: "px-3.5 py-2 text-xs sm:text-sm gap-2 h-9",
        md: "px-3.5 py-2 text-xs sm:text-sm gap-2 h-9",
        lg: "px-4.5 py-2.5 text-sm sm:text-base gap-2.5 h-10",
        icon: "h-8 w-8 p-0",
        "icon-sm": "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ComponentPropsWithoutRef<typeof BaseButton>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      isLoading = false,
      disabled,
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <BaseButton
        ref={ref}
        data-slot="button"
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>Processing...</span>
          </>
        ) : (
          children
        )}
      </BaseButton>
    );
  },
);

Button.displayName = "Button";
