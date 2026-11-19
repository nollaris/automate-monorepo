"use client";

import * as React from "react";
import { Toaster as SonnerToaster, toast, type ToasterProps } from "sonner";

export { toast };

export function Toaster({
  position = "top-right",
  theme = "system",
  ...props
}: ToasterProps) {
  return (
    <SonnerToaster
      theme={theme}
      position={position}
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "font-sans text-xs rounded-md border border-border bg-card text-card-foreground shadow-md",
          title: "font-semibold text-foreground",
          description: "text-muted-foreground text-xs",
          actionButton:
            "bg-primary text-primary-foreground text-xs font-medium rounded-md px-2.5 py-1",
          cancelButton:
            "bg-muted text-muted-foreground text-xs font-medium rounded-md px-2.5 py-1",
        },
      }}
      {...props}
    />
  );
}
