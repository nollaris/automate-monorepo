"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@repo/ui/components/breadcrumb";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { Skeleton } from "@repo/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@repo/ui/components/tooltip";
import {
  resolveBreadcrumbs,
  type ResolvedBreadcrumbItem,
} from "@/config/navigation";
import { useBreadcrumbOverride } from "@/providers/breadcrumb-provider";

const FALLBACK_ERROR_LABEL = "ไม่พบข้อมูล";

function TruncatedLabel({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={`inline-block max-w-[160px] truncate whitespace-nowrap align-bottom ${className ?? ""}`}
          >
            {label}
          </span>
        }
      />
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function HeaderBreadcrumb() {
  const pathname = usePathname();
  const override = useBreadcrumbOverride();
  const items = resolveBreadcrumbs(pathname);

  const isTopLevel = items.length <= 1;
  const lastItem = items[items.length - 1];
  const parentItem = items.length > 1 ? items[items.length - 2] : null;

  const isDynamicLoading = Boolean(
    lastItem?.isDynamic && !override?.label && !override?.isError,
  );

  const resolveCurrentLabel = (item: ResolvedBreadcrumbItem): string => {
    if (!item.isDynamic) return item.label;
    if (override?.label) return override.label;
    return FALLBACK_ERROR_LABEL;
  };

  if (isTopLevel && lastItem) {
    return (
      <TooltipProvider>
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="whitespace-nowrap">
                <TruncatedLabel label={lastItem.label} />
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </TooltipProvider>
    );
  }

  const shouldCollapse = items.length > 3;
  const firstItem = shouldCollapse ? items[0] : null;
  const middleItems = shouldCollapse ? items.slice(1, -2) : [];
  const trailingItems = shouldCollapse ? items.slice(-2) : items;

  const renderLinkItem = (item: ResolvedBreadcrumbItem) => (
    <BreadcrumbItem key={item.href} className="min-w-0 shrink-0">
      <BreadcrumbLink
        render={
          <Link href={item.href} className="inline-flex min-w-0 items-center" />
        }
      >
        <TruncatedLabel label={item.label} />
      </BreadcrumbLink>
    </BreadcrumbItem>
  );

  const renderCurrentItem = (item: ResolvedBreadcrumbItem) => (
    <BreadcrumbItem key={item.href} className="min-w-0">
      {isDynamicLoading ? (
        <Skeleton
          aria-label="กำลังโหลดชื่อรายการ"
          className="h-4 w-24 shrink-0"
        />
      ) : (
        <BreadcrumbPage className="whitespace-nowrap">
          <TruncatedLabel
            label={resolveCurrentLabel(item)}
            className={item.isDynamic && override?.label ? "font-mono" : undefined}
          />
        </BreadcrumbPage>
      )}
    </BreadcrumbItem>
  );

  return (
    <TooltipProvider>
      {/* Mobile: show only "← {parent page}" */}
      {parentItem && (
        <nav aria-label="breadcrumb" className="flex min-w-0 md:hidden">
          <Link
            href={parentItem.href}
            className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
            title={parentItem.label}
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="max-w-[180px] truncate whitespace-nowrap">
              {parentItem.label}
            </span>
          </Link>
        </nav>
      )}

      {/* Desktop: full breadcrumb with ellipsis dropdown when > 3 levels */}
      <Breadcrumb className="hidden min-w-0 md:flex">
        <BreadcrumbList className="flex-nowrap">
          {shouldCollapse && firstItem && (
            <>
              {renderLinkItem(firstItem)}
              <BreadcrumbSeparator />
              <BreadcrumbItem className="shrink-0">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label="แสดงเส้นทางที่ซ่อนอยู่"
                    className="flex size-5 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <BreadcrumbEllipsis />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {middleItems.map((mid) => (
                      <DropdownMenuItem
                        key={mid.href}
                        render={<Link href={mid.href} />}
                      >
                        <span className="max-w-[220px] truncate">
                          {mid.label}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </>
          )}

          {trailingItems.map((item, idx) => (
            <React.Fragment key={item.href}>
              {item.isCurrent ? renderCurrentItem(item) : renderLinkItem(item)}
              {idx < trailingItems.length - 1 && <BreadcrumbSeparator />}
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </TooltipProvider>
  );
}
