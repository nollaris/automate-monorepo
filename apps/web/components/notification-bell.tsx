"use client";

import React from "react";
import { Bell, CheckCheck, Trash2 } from "lucide-react";
import { useNotifications } from "@/context/notification-context";
import { formatThaiDateTime } from "@/lib/date";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";

const dotColorMap = {
  success: "bg-done",
  error: "bg-destructive",
  warning: "bg-pending",
  info: "bg-primary",
} as const;

export function NotificationBell() {
  const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll } =
    useNotifications();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="relative"
            title="Notifications"
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : "Notifications"
            }
          />
        }
      >
        <Bell className="w-4 h-4 text-foreground" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground font-mono text-[10px] font-semibold flex items-center justify-center leading-none">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="px-3 py-2.5 flex items-center justify-between border-b border-border">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Notifications
            </span>
            {unreadCount > 0 && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-ad-blue-surface text-primary font-semibold">
                {unreadCount} new
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                title="Mark all as read"
              >
                <CheckCheck className="w-3 h-3" />
                <span>Read all</span>
              </button>
            )}
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                title="Clear all notifications"
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-border/70">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              No notifications yet
            </div>
          ) : (
            notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => markAsRead(item.id)}
                className={`w-full text-left px-3 py-2.5 flex items-start gap-2.5 transition hover:bg-muted/50 cursor-pointer focus-visible:outline-none focus-visible:bg-muted ${
                  item.read ? "opacity-75" : "bg-ad-blue-surface/30"
                }`}
              >
                <span
                  className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dotColorMap[item.type]}`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-foreground leading-snug break-words">
                    {item.message}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    {formatThaiDateTime(item.createdAt, {
                      includeSeconds: true,
                    })}
                  </p>
                </div>
                {!item.read && (
                  <span
                    className="mt-1.5 w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                    aria-label="Unread"
                  />
                )}
              </button>
            ))
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
