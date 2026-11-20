import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium tracking-tight border",
  {
    variants: {
      variant: {
        default: "bg-ad-blue-surface text-ad-blue border-ad-blue/30",
        secondary: "bg-muted text-muted-foreground border-border",
        neutral: "bg-muted text-muted-foreground border-border",
        success: "bg-done-surface text-done border-done/30",
        warning: "bg-pending-surface text-pending border-pending/30",
        info: "bg-ad-blue-surface text-ad-blue border-ad-blue/30",
        cobalt: "bg-ad-blue-surface text-ad-blue border-ad-blue/30",
        violet: "bg-mail-violet-surface text-mail-violet border-mail-violet/30",
        danger: "bg-destructive/10 text-destructive border-destructive/30",
        destructive:
          "bg-destructive/10 text-destructive border-destructive/30",
        outline: "bg-transparent text-foreground border-border",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

const dotColors: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-ad-blue",
  secondary: "bg-muted-foreground",
  neutral: "bg-muted-foreground",
  success: "bg-done",
  warning: "bg-pending",
  info: "bg-ad-blue",
  cobalt: "bg-ad-blue",
  violet: "bg-mail-violet",
  danger: "bg-destructive",
  destructive: "bg-destructive",
  outline: "bg-foreground",
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode;
  dot?: boolean;
}

export function Badge({
  variant = "neutral",
  children,
  className,
  icon,
  dot = false,
  ...props
}: BadgeProps) {
  const resolvedVariant = variant ?? "neutral";
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant: resolvedVariant }), className)}
      {...props}
    >
      {dot && (
        <span
          className={cn(
            "w-1.5 h-1.5 rounded-full shrink-0",
            dotColors[resolvedVariant],
          )}
        />
      )}
      {icon && <span className="inline-flex items-center shrink-0">{icon}</span>}
      {children}
    </span>
  );
}
