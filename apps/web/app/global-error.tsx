"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { Card, CardContent } from "@repo/ui/components/card";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled global error:", error);
  }, [error]);

  return (
    <html lang="th">
      <body className="min-h-screen bg-background text-foreground flex items-center justify-center p-4 antialiased">
        <Card className="w-full max-w-md py-0 shadow-xs">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-base font-semibold tracking-tight">
                  Something went wrong
                </h1>
                <p className="text-xs text-muted-foreground">
                  An unexpected application error occurred.
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => reset()}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Try again
            </Button>
          </CardContent>
        </Card>
      </body>
    </html>
  );
}
