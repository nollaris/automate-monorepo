"use client";

import Link from "next/link";
import { Server } from "lucide-react";
import { buttonVariants } from "@repo/ui/components/button";

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-background text-foreground">
      <div className="w-full max-w-sm rounded-md border border-border bg-card p-6 text-left shadow-xs space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="font-mono text-xs text-muted-foreground block">
              Error 404
            </span>
            <h1 className="text-base font-semibold text-foreground tracking-tight">
              Page not found
            </h1>
          </div>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-prose">
          The page you requested does not exist or has been moved. Return to the
          provisioning overview to continue.
        </p>
        <Link
          href="/"
          className={buttonVariants({ variant: "primary", size: "sm" })}
        >
          Return to overview
        </Link>
      </div>
    </div>
  );
}
