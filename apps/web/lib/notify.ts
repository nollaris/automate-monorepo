import { toast } from "@repo/ui/components/sonner";

export type NotificationType = "success" | "error" | "warning" | "info";

export interface NotificationEvent {
  id: string;
  type: NotificationType;
  message: string;
  createdAt: string;
}

type Listener = (event: NotificationEvent) => void;
const listeners = new Set<Listener>();

export function subscribeNotifications(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emit(type: NotificationType, message: string, id?: string) {
  const event: NotificationEvent = {
    id: id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    message,
    createdAt: new Date().toISOString(),
  };
  listeners.forEach((fn) => fn(event));
}

export const notify = {
  success(message: string, options?: { id?: string }) {
    toast.success(message, options);
    emit("success", message, options?.id);
  },
  error(message: string, options?: { id?: string }) {
    toast.error(message, options);
    emit("error", message, options?.id);
  },
  warning(message: string, options?: { id?: string }) {
    toast.warning(message, options);
    emit("warning", message, options?.id);
  },
  info(message: string, options?: { id?: string }) {
    toast.info(message, options);
    emit("info", message, options?.id);
  },
  loading(message: string, options?: { id?: string }) {
    return toast.loading(message, options);
  },
};
