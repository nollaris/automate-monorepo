"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl";
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  children,
  maxWidth = "2xl",
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClass = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
    "3xl": "max-w-3xl",
    "4xl": "max-w-4xl",
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#1d2330]/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="flex min-h-dvh sm:min-h-full items-end sm:items-center justify-center p-0 sm:p-4 text-center">
        <div
          className={`relative transform overflow-hidden rounded-t-xl sm:rounded-lg bg-white dark:bg-[#181e28] text-left shadow-xl transition-all w-full max-h-[92dvh] sm:max-h-[90dvh] flex flex-col ${maxWidthClass} border border-[#e2e2dc] dark:border-[#283244] animate-fadeIn`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          {title && (
            <div className="flex items-center justify-between border-b border-[#e2e2dc] dark:border-[#283244] px-4 sm:px-5 py-3 shrink-0">
              <div className="text-xs sm:text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                {title}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded text-[#667085] hover:text-[#1d2330] dark:text-[#94a3b8] dark:hover:text-[#f3f4f6] hover:bg-[#eeeee9] dark:hover:bg-[#202735] flex items-center justify-center transition cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Body */}
          <div className="px-4 sm:px-5 py-4 overflow-y-auto flex-1">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};
