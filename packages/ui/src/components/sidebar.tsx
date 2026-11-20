"use client";

import * as React from "react";
import { PanelLeft } from "lucide-react";
import { cn } from "../lib/utils";
import { Button, type ButtonProps } from "./button";
import { Sheet, SheetContent } from "./sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./tooltip";

const SIDEBAR_WIDTH = "15rem";
const SIDEBAR_WIDTH_ICON = "3.5rem";

export interface SidebarContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  toggleSidebar: () => void;
  toggleMobile: () => void;
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }
  return context;
}

export interface SidebarProviderProps extends React.HTMLAttributes<HTMLDivElement> {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function SidebarProvider({
  defaultOpen = false,
  open: openProp,
  onOpenChange: setOpenProp,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps) {
  const [_open, _setOpen] = React.useState(defaultOpen);
  const [openMobile, setOpenMobile] = React.useState(false);

  const open = openProp ?? _open;
  const setOpen = React.useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      const next = typeof value === "function" ? value(open) : value;
      if (setOpenProp) {
        setOpenProp(next);
      } else {
        _setOpen(next);
      }
    },
    [open, setOpenProp],
  );

  const toggleSidebar = React.useCallback(() => {
    setOpen((prev) => !prev);
  }, [setOpen]);

  const toggleMobile = React.useCallback(() => {
    setOpenMobile((prev) => !prev);
  }, []);

  const value = React.useMemo<SidebarContextValue>(
    () => ({
      open,
      setOpen,
      openMobile,
      setOpenMobile,
      toggleSidebar,
      toggleMobile,
    }),
    [open, setOpen, openMobile, toggleSidebar, toggleMobile],
  );

  return (
    <SidebarContext.Provider value={value}>
      <TooltipProvider delay={200}>
        <div
          data-slot="sidebar-wrapper"
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH,
              "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
              ...style,
            } as React.CSSProperties
          }
          className={cn(
            "group/sidebar-wrapper flex min-h-dvh w-full bg-background text-foreground",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  );
}

export interface SidebarProps extends React.HTMLAttributes<HTMLElement> {
  side?: "left" | "right";
  collapsible?: "icon" | "none";
}

export function Sidebar({
  side = "left",
  collapsible = "icon",
  className,
  children,
  ...props
}: SidebarProps) {
  const { open, openMobile, setOpenMobile } = useSidebar();
  const state = collapsible === "none" || open ? "expanded" : "collapsed";

  return (
    <>
      {/* Mobile Sheet Drawer (below md) */}
      <div className="md:hidden">
        <Sheet open={openMobile} onOpenChange={setOpenMobile}>
          <SheetContent
            side={side}
            showCloseButton={false}
            data-slot="sidebar"
            data-mobile="true"
            className="w-64 bg-sidebar text-sidebar-foreground border-sidebar-border p-0"
          >
            <div className="flex h-full w-full flex-col">{children}</div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop Sidebar Rail (md and above) */}
      <aside
        data-slot="sidebar"
        data-state={state}
        data-collapsible={state === "collapsed" ? collapsible : ""}
        className={cn(
          "group/sidebar hidden md:flex flex-col shrink-0 sticky top-0 h-dvh bg-sidebar text-sidebar-foreground border-sidebar-border transition-[width] duration-200 ease-in-out z-30",
          side === "left" ? "border-r" : "border-l",
          state === "expanded"
            ? "w-[var(--sidebar-width)]"
            : "w-[var(--sidebar-width-icon)]",
          className,
        )}
        {...props}
      >
        {children}
      </aside>
    </>
  );
}

export function SidebarTrigger({
  className,
  onClick,
  ...props
}: ButtonProps) {
  const { toggleSidebar, toggleMobile } = useSidebar();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        data-slot="sidebar-trigger-mobile"
        className={cn("md:hidden", className)}
        onClick={(e) => {
          onClick?.(e);
          toggleMobile();
        }}
        aria-label="Open navigation menu"
        {...props}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        data-slot="sidebar-trigger"
        className={cn("hidden md:inline-flex", className)}
        onClick={(e) => {
          onClick?.(e);
          toggleSidebar();
        }}
        aria-label="Toggle sidebar"
        {...props}
      >
        <PanelLeft className="h-4 w-4" />
      </Button>
    </>
  );
}

export function SidebarInset({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-inset"
      className={cn(
        "relative flex flex-1 flex-col min-w-0 bg-background",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn(
        "flex flex-col gap-2 border-b border-sidebar-border p-3",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn(
        "mt-auto flex flex-col gap-2 border-t border-sidebar-border p-2",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden p-2",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarGroup({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-group"
      className={cn("relative flex w-full min-w-0 flex-col", className)}
      {...props}
    />
  );
}

export function SidebarGroupLabel({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        "flex h-7 shrink-0 items-center px-2 text-xs font-medium text-muted-foreground group-data-[collapsible=icon]/sidebar:hidden",
        className,
      )}
      {...props}
    />
  );
}

export function SidebarGroupContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-group-content"
      className={cn("w-full text-xs", className)}
      {...props}
    />
  );
}

export function SidebarMenu({
  className,
  ...props
}: React.HTMLAttributes<HTMLUListElement>) {
  return (
    <ul
      data-slot="sidebar-menu"
      className={cn("flex w-full min-w-0 flex-col gap-1", className)}
      {...props}
    />
  );
}

export function SidebarMenuItem({
  className,
  ...props
}: React.HTMLAttributes<HTMLLIElement>) {
  return (
    <li
      data-slot="sidebar-menu-item"
      className={cn("group/menu-item relative", className)}
      {...props}
    />
  );
}

export interface SidebarMenuButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isActive?: boolean;
  tooltip?: string;
  size?: "default" | "sm" | "lg";
  render?: React.ReactElement;
}

const sidebarMenuButtonSizeClasses = {
  default: "h-8 text-xs",
  sm: "h-7 text-xs",
  lg: "h-12 text-xs group-data-[collapsible=icon]/sidebar:p-0!",
} as const;

export const SidebarMenuButton = React.forwardRef<
  HTMLButtonElement,
  SidebarMenuButtonProps
>(
  (
    {
      isActive = false,
      tooltip,
      size = "default",
      className,
      render,
      children,
      ...props
    },
    ref,
  ) => {
    const { open } = useSidebar();

    const classes = cn(
      "peer/menu-button relative flex w-full items-center gap-2 overflow-hidden rounded-md px-2 py-1.5 text-left outline-none transition-[width,height,padding,colors] cursor-pointer",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/40",
      "group-data-[collapsible=icon]/sidebar:size-9! group-data-[collapsible=icon]/sidebar:justify-center group-data-[collapsible=icon]/sidebar:p-2!",
      sidebarMenuButtonSizeClasses[size],
      isActive
        ? "bg-sidebar-accent text-sidebar-accent-foreground font-semibold before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-sidebar-primary"
        : "text-muted-foreground hover:bg-muted hover:text-sidebar-foreground font-medium",
      className,
    );

  const element = render ? (
    React.cloneElement(render, {
      "data-slot": "sidebar-menu-button",
      "data-active": isActive,
      className: cn(classes, (render.props as { className?: string }).className),
      children,
    } as Record<string, unknown>)
  ) : (
    <button
      ref={ref}
      type="button"
      data-slot="sidebar-menu-button"
      data-active={isActive}
      className={classes}
      {...props}
    >
      {children}
    </button>
  );

  if (!tooltip || open) {
    return element;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={element} />
      <TooltipContent side="right" className="hidden md:block">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
});
SidebarMenuButton.displayName = "SidebarMenuButton";

export function SidebarRail({
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { toggleSidebar } = useSidebar();

  return (
    <button
      type="button"
      data-slot="sidebar-rail"
      aria-label="Toggle Sidebar"
      tabIndex={-1}
      onClick={toggleSidebar}
      title="Toggle Sidebar"
      className={cn(
        "hidden md:flex absolute inset-y-0 -right-1.5 z-20 w-3 cursor-ew-resize items-center justify-center after:h-full after:w-px after:bg-transparent hover:after:bg-sidebar-border transition-colors",
        className,
      )}
      {...props}
    />
  );
}
