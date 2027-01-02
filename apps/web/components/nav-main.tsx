"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight, type LucideIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@repo/ui/components/sidebar";
import { cn } from "@repo/ui/lib/utils";

export interface NavSubItem {
  title: string;
  url: string;
  exact?: boolean;
}

export interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
  exact?: boolean;
  defaultOpen?: boolean;
  items?: NavSubItem[];
}

function isPathActive(pathname: string, url: string, exact?: boolean): boolean {
  return exact
    ? pathname === url
    : pathname === url || pathname.startsWith(`${url}/`);
}

function CollapsibleNavItem({
  item,
  pathname,
  isCollapsed,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  isCollapsed: boolean;
  onNavigate: () => void;
}) {
  const Icon = item.icon;
  const subItems = item.items ?? [];
  const isGroupActive = subItems.some((sub) =>
    isPathActive(pathname, sub.url, sub.exact),
  );

  const [open, setOpen] = React.useState(
    () => isGroupActive || Boolean(item.defaultOpen),
  );
  const [dropdownOpen, setDropdownOpen] = React.useState(false);
  const [prevIsGroupActive, setPrevIsGroupActive] =
    React.useState(isGroupActive);

  if (isGroupActive !== prevIsGroupActive) {
    setPrevIsGroupActive(isGroupActive);
    if (isGroupActive) {
      setOpen(true);
    }
  }

  if (isCollapsed) {
    return (
      <SidebarMenuItem>
        <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                isActive={isGroupActive}
                tooltip={{ children: item.title, hidden: dropdownOpen }}
                className="rounded-[var(--radius-panel)] border-l-2 border-transparent data-active:border-primary data-active:bg-sidebar-accent data-active:font-semibold data-active:text-foreground data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground group-data-[collapsible=icon]:border-l-0 group-data-[collapsible=icon]:data-active:text-primary"
              />
            }
          >
            <Icon />
            <span>{item.title}</span>
            <ChevronRight className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-auto min-w-48 rounded-[var(--radius-overlay)]"
            side="right"
            align="start"
            sideOffset={8}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel>{item.title}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {subItems.map((subItem) => {
                const isSubActive = isPathActive(
                  pathname,
                  subItem.url,
                  subItem.exact,
                );
                return (
                  <DropdownMenuItem
                    key={subItem.url}
                    className={cn(
                      isSubActive &&
                        "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
                    )}
                    render={
                      <Link
                        href={subItem.url}
                        onClick={() => {
                          setDropdownOpen(false);
                          onNavigate();
                        }}
                      />
                    }
                  >
                    <span>{subItem.title}</span>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    );
  }

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      className="group/collapsible"
      render={<SidebarMenuItem />}
    >
      <Collapsible.Trigger render={<SidebarMenuButton tooltip={item.title} />}>
        <Icon />
        <span>{item.title}</span>
        <ChevronRight className="ml-auto transition-transform duration-200 group-data-[open]/collapsible:rotate-90" />
      </Collapsible.Trigger>
      <Collapsible.Panel>
        <SidebarMenuSub>
          {subItems.map((subItem) => (
            <SidebarMenuSubItem key={subItem.url}>
              <SidebarMenuSubButton
                isActive={isPathActive(pathname, subItem.url, subItem.exact)}
                className="rounded-[var(--radius-panel)] border-l-2 border-transparent data-active:border-primary data-active:bg-sidebar-accent data-active:font-semibold data-active:text-foreground"
                render={<Link href={subItem.url} onClick={onNavigate} />}
              >
                <span>{subItem.title}</span>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

export function NavMain({
  label,
  items,
}: {
  label?: string;
  items: NavItem[];
}) {
  const pathname = usePathname();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const isCollapsed = state === "collapsed" && !isMobile;

  if (items.length === 0) return null;

  return (
    <SidebarGroup className="py-1.5">
      {label && (
        <SidebarGroupLabel className="px-2 text-xs font-medium text-muted-foreground">
          {label}
        </SidebarGroupLabel>
      )}
      <SidebarMenu>
        {items.map((item) => {
          const Icon = item.icon;
          const subItems = item.items ?? [];

          if (subItems.length === 0) {
            return (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton
                  isActive={isPathActive(pathname, item.url, item.exact)}
                  tooltip={item.title}
                  className="rounded-[var(--radius-panel)] border-l-2 border-transparent data-active:border-primary data-active:bg-sidebar-accent data-active:font-semibold data-active:text-foreground group-data-[collapsible=icon]:border-l-0 group-data-[collapsible=icon]:data-active:text-primary"
                  render={
                    <Link
                      href={item.url}
                      onClick={() => setOpenMobile(false)}
                    />
                  }
                >
                  <Icon />
                  <span>{item.title}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          }

          return (
            <CollapsibleNavItem
              key={item.title}
              item={item}
              pathname={pathname}
              isCollapsed={isCollapsed}
              onNavigate={() => setOpenMobile(false)}
            />
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
