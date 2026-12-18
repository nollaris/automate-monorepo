"use client";

import React, { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { copyToClipboard } from "@/lib/clipboard";

export interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  size?: React.ComponentProps<typeof Button>["size"];
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
}

export function CopyButton({
  text,
  label = "คัดลอก",
  copiedLabel = "คัดลอกแล้ว",
  size = "sm",
  variant = "outline",
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await copyToClipboard(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      onClick={handleCopy}
      className={className}
    >
      {copied ? (
        <Check data-icon="inline-start" className="text-emerald-600" />
      ) : (
        <Copy data-icon="inline-start" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </Button>
  );
}
