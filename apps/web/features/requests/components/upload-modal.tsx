"use client";

import React, { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@repo/ui/components/button";
import { AppDialog } from "@/components/ui/app-dialog";
import { LoadingButton } from "@/components/ui/loading-button";
import { StatusToast } from "@/components/ui/status-toast";
import { requestService } from "@/lib/api/requests";
import { requestKeys } from "@/lib/query-keys";
import { FileText, UploadCloud, X } from "lucide-react";

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const queryClient = useQueryClient();
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadMutation = useMutation({
    mutationFn: (selectedFiles: File[]) =>
      requestService.uploadPdfs(selectedFiles),
    onSuccess: (res) => {
      if (res.success) {
        queryClient.invalidateQueries({ queryKey: requestKeys.lists() });
        queryClient.invalidateQueries({ queryKey: requestKeys.summary() });
        onSuccess(res.message);
        setFiles([]);
        onClose();
      } else {
        setErrorMsg(res.message || "An error occurred while processing files.");
      }
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || "Failed to upload file(s).");
    },
  });
  const isLoading = uploadMutation.isPending;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(Array.from(e.target.files));
    }
  };

  const addFiles = (newFiles: File[]) => {
    setErrorMsg("");
    const pdfOnly = newFiles.filter((f) =>
      f.name.toLowerCase().endsWith(".pdf"),
    );
    if (pdfOnly.length < newFiles.length) {
      setErrorMsg("Skipped non-PDF files");
    }
    setFiles((prev) => {
      const existingNames = new Set(prev.map((f) => f.name));
      const unique = pdfOnly.filter((f) => !existingNames.has(f.name));
      return [...prev, ...unique];
    });
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = () => {
    if (files.length === 0) {
      setErrorMsg("Please select at least 1 PDF file.");
      return;
    }
    setErrorMsg("");
    uploadMutation.mutate(files);
  };

  return (
    <AppDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !isLoading) {
          setFiles([]);
          setErrorMsg("");
          onClose();
        }
      }}
      preventDismiss={isLoading}
      title={
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-muted text-foreground flex items-center justify-center text-xs">
            <UploadCloud className="w-3.5 h-3.5" />
          </div>
          <span>Import Request Forms (PDF)</span>
        </div>
      }
      maxWidth="lg"
    >
      <div className="space-y-3.5">
        {errorMsg && <StatusToast tone="error" message={errorMsg} />}

        {/* Dropzone */}
        <div
          role="button"
          tabIndex={0}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border-2 border-dashed rounded-md p-6 text-center cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            isDragging
              ? "border-primary bg-primary/5"
              : "border-border hover:border-primary bg-background/50"
          }`}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInput}
            multiple
            accept=".pdf"
            className="hidden"
          />
          <div className="w-9 h-9 rounded-md bg-muted text-primary flex items-center justify-center mx-auto mb-2 text-base">
            <FileText className="w-4.5 h-4.5" />
          </div>
          <p className="text-xs font-semibold text-foreground">
            Drag PDF files here, or click to browse
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Parses hospital employee request forms and extracts AD/Mailbox
            boundaries
          </p>
        </div>

        {/* Selected files preview */}
        {files.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-foreground">
                Selected Files ({files.length})
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setFiles([])}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Clear all
              </Button>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
              {files.map((file, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-md bg-background border border-border text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span className="font-medium text-foreground truncate">
                      {file.name}
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0 font-mono">
                      ({(file.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => removeFile(idx)}
                    aria-label={`Remove ${file.name}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer buttons */}
        <div className="pt-2 flex items-center justify-end gap-2 border-t border-border">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <LoadingButton
            type="button"
            variant="default"
            size="sm"
            onClick={handleSubmit}
            isLoading={isLoading}
            disabled={files.length === 0}
          >
            <span>Process & Import</span>
          </LoadingButton>
        </div>
      </div>
    </AppDialog>
  );
};
