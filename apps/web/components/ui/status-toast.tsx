"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

export interface StatusToastProps {
  tone?: "error" | "success" | "warning" | "info";
  title?: string;
  message: string;
  /** Called when the toast is dismissed or auto-closes (use to clear state). */
  onClose?: () => void;
  /** Kept for call-site compatibility; toasts are not styled per-site. */
  className?: string;
}

/**
 * Renders nothing; fires a toast when mounted or when its content changes.
 * Drop-in replacement for the former inline StatusAlert card.
 */
export function StatusToast({
  tone = "info",
  title,
  message,
  onClose,
}: StatusToastProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!message) return;
    toast[tone](title ?? message, {
      id: `${tone}:${title ?? ""}:${message}`,
      description: title ? message : undefined,
      onDismiss: () => onCloseRef.current?.(),
      onAutoClose: () => onCloseRef.current?.(),
    });
  }, [tone, title, message]);

  return null;
}
