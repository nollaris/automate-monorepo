"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import { ChevronRight, type LucideIcon } from "lucide-react";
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
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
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
  const [prevIsGroupActive, setPrevIsGroupActive] =
    React.useState(isGroupActive);

  if (isGroupActive !== prevIsGroupActive) {
    setPrevIsGroupActive(isGroupActive);
    if (isGroupActive) {
      setOpen(true);
    }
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
  const { setOpenMobile } = useSidebar();

  if (items.length === 0) return null;

  return (
    <SidebarGroup>
      {label && <SidebarGroupLabel>{label}</SidebarGroupLabel>}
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
              onNavigate={() => setOpenMobile(false)}
            />
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
