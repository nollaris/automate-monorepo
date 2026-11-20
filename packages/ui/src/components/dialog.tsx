"use client";

import * as React from "react";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "../lib/utils";

export const Dialog = BaseDialog.Root;
export const DialogTrigger = BaseDialog.Trigger;
export const DialogPortal = BaseDialog.Portal;
export const DialogClose = BaseDialog.Close;

export const DialogBackdrop = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<typeof BaseDialog.Backdrop>
>(({ className, ...props }, ref) => (
  <BaseDialog.Backdrop
    ref={ref}
    data-slot="dialog-backdrop"
    className={cn(
      "fixed inset-0 z-50 bg-graphite/60 dark:bg-black/70 backdrop-blur-xs transition-opacity",
      className,
    )}
    {...props}
  />
));
DialogBackdrop.displayName = "DialogBackdrop";

const maxWidthClasses = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
} as const;

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof BaseDialog.Popup> {
  maxWidth?: keyof typeof maxWidthClasses;
  showCloseButton?: boolean;
  backdropClassName?: string;
}

export const DialogContent = React.forwardRef<
  HTMLDivElement,
  DialogContentProps
>(
  (
    {
      className,
      children,
      maxWidth = "lg",
      showCloseButton = true,
      backdropClassName,
      ...props
    },
    ref,
  ) => (
    <DialogPortal>
      <DialogBackdrop className={backdropClassName} />
      <div className="fixed inset-0 z-50 flex min-h-dvh items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
        <BaseDialog.Popup
          ref={ref}
          data-slot="dialog-content"
          aria-modal="true"
          className={cn(
            "pointer-events-auto relative w-full max-h-[92dvh] sm:max-h-[90dvh] flex flex-col overflow-hidden rounded-t-lg sm:rounded-lg bg-card text-card-foreground border border-border shadow-xl text-left focus:outline-none",
            maxWidthClasses[maxWidth],
            className,
          )}
          {...props}
        >
          {children}
          {showCloseButton && (
            <BaseDialog.Close
              aria-label="Close dialog"
              className="absolute right-3 top-2.5 w-7 h-7 rounded text-muted-foreground hover:text-foreground hover:bg-muted flex items-center justify-center transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <X className="w-3.5 h-3.5" />
            </BaseDialog.Close>
          )}
        </BaseDialog.Popup>
      </div>
    </DialogPortal>
  ),
);
DialogContent.displayName = "DialogContent";

export function DialogHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex flex-col gap-1 border-b border-border px-4 sm:px-5 py-3 pr-11 shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export const DialogTitle = React.forwardRef<
  HTMLHeadingElement,
  React.ComponentPropsWithoutRef<typeof BaseDialog.Title>
>(({ className, ...props }, ref) => (
  <BaseDialog.Title
    ref={ref}
    data-slot="dialog-title"
    className={cn(
      "text-xs sm:text-sm font-semibold text-foreground tracking-tight",
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = "DialogTitle";

export const DialogDescription = React.forwardRef<
  HTMLParagraphElement,
  React.ComponentPropsWithoutRef<typeof BaseDialog.Description>
>(({ className, ...props }, ref) => (
  <BaseDialog.Description
    ref={ref}
    data-slot="dialog-description"
    className={cn("text-xs text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = "DialogDescription";

export function DialogBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("px-4 sm:px-5 py-4 overflow-y-auto flex-1", className)}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 sm:px-5 py-3 shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: keyof typeof maxWidthClasses;
  dismissible?: boolean;
}

/**
 * Convenience wrapper around Base UI Dialog for modal overlays.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = "2xl",
  dismissible = true,
}: ModalProps) {
  return (
    <Dialog
      open={isOpen}
      disablePointerDismissal={!dismissible}
      onOpenChange={(open) => {
        if (!open && dismissible) onClose();
      }}
    >
      <DialogContent
        maxWidth={maxWidth}
        showCloseButton={dismissible && Boolean(title)}
      >
        {title ? (
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
        ) : (
          <DialogTitle className="sr-only">Dialog</DialogTitle>
        )}
        <DialogBody>{children}</DialogBody>
      </DialogContent>
    </Dialog>
  );
}
