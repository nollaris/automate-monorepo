"use client";

import React from "react";
import Link from "next/link";
import { cn } from "@repo/ui/lib/utils";
import type { StatusTone } from "@/components/status-badge";

export interface SummaryStripItem {
  key?: string;
  label: string;
  value: React.ReactNode;
  tone?: StatusTone;
  href?: string;
  onClick?: () => void;
  active?: boolean;
}

export interface SummaryStripProps {
  items: SummaryStripItem[];
  className?: string;
}

const VALUE_TONE_CLASS: Record<StatusTone, string> = {
  pending: "text-status-pending",
  active: "text-status-active",
  done: "text-status-done",
  rejected: "text-status-rejected",
  urgent: "text-status-urgent",
  neutral: "text-foreground",
};

const DOT_TONE_CLASS: Record<StatusTone, string> = {
  pending: "bg-status-pending",
  active: "bg-status-active",
  done: "bg-status-done",
  rejected: "bg-status-rejected",
  urgent: "bg-status-urgent",
  neutral: "bg-status-neutral",
};

/**
 * Single-row horizontal ledger summary strip separated by vertical hairlines.
 * Items may be static readouts, links, or interactive filter triggers.
 */
export function SummaryStrip({ items, className }: SummaryStripProps) {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        "flex items-stretch divide-x divide-border overflow-x-auto border-y border-border bg-card",
        className,
      )}
    >
      {items.map((item, idx) => {
        const key = item.key ?? `${item.label}-${idx}`;
        const tone = item.tone ?? "neutral";
        const content = (
          <>
            <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
              {item.tone && item.tone !== "neutral" && (
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    DOT_TONE_CLASS[tone],
                  )}
                />
              )}
              <span>{item.label}</span>
            </span>
            <span
              className={cn(
                "font-heading text-lg font-semibold leading-tight tabular-nums md:text-xl",
                VALUE_TONE_CLASS[tone],
              )}
            >
              {item.value}
            </span>
          </>
        );

        const baseClass = cn(
          "relative flex min-w-32 flex-1 flex-col justify-between gap-1 px-4 py-3 text-left transition-colors",
          item.active
            ? "bg-accent/60 border-b-2 border-b-primary"
            : "border-b-2 border-b-transparent",
        );

        if (item.href) {
          return (
            <Link
              key={key}
              href={item.href}
              className={cn(
                baseClass,
                "hover:bg-muted/60 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              )}
            >
              {content}
            </Link>
          );
        }

        if (item.onClick) {
          return (
            <button
              key={key}
              type="button"
              onClick={item.onClick}
              aria-pressed={item.active}
              className={cn(
                baseClass,
                "cursor-pointer hover:bg-muted/60 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              )}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={key} className={baseClass}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

