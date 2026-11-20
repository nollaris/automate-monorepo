"use client";

import React, { useState, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Modal } from "@repo/ui/components/dialog";
import { Button } from "@repo/ui/components/button";
import { requestService } from "@/lib/api";
import { requestKeys } from "@/lib/query-keys";
import { UploadCloud, AlertCircle, FileText, X } from "lucide-react";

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
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) {
          setFiles([]);
          setErrorMsg("");
          onClose();
        }
      }}
      title={
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#2f5bea]/10 text-[#2f5bea] flex items-center justify-center text-xs">
            <UploadCloud className="w-3.5 h-3.5" />
          </div>
          <span>Import Request Forms (PDF)</span>
        </div>
      }
      maxWidth="lg"
    >
      <div className="space-y-3.5">
        {errorMsg && (
          <div className="p-3 rounded-md bg-[#fef2f2] dark:bg-[#2e1313] border border-[#dc2626]/30 text-[#dc2626] dark:text-[#f87171] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Dropzone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-md p-6 text-center cursor-pointer transition ${
            isDragging
              ? "drag-active"
              : "border-[#e2e2dc] dark:border-[#283244] hover:border-[#2f5bea] bg-[#f6f6f3]/50 dark:bg-[#11151c]/50"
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
          <div className="w-9 h-9 rounded-md bg-[#eeeee9] dark:bg-[#202735] text-[#2f5bea] flex items-center justify-center mx-auto mb-2 text-base">
            <FileText className="w-4.5 h-4.5" />
          </div>
          <p className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
            Drag PDF files here, or click to browse
          </p>
          <p className="text-[11px] text-[#667085] dark:text-[#94a3b8] mt-0.5">
            Parses hospital employee request forms and extracts AD/Mailbox
            boundaries
          </p>
        </div>

        {/* Selected files preview */}
        {files.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold text-[#1d2330] dark:text-[#f3f4f6]">
                Selected Files ({files.length})
              </span>
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-[11px] text-[#667085] hover:text-[#dc2626] transition cursor-pointer"
              >
                Clear all
              </button>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
              {files.map((file, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2 rounded-md bg-[#f6f6f3] dark:bg-[#11151c] border border-[#e2e2dc] dark:border-[#283244] text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-3.5 h-3.5 text-[#2f5bea] shrink-0" />
                    <span className="font-medium text-[#1d2330] dark:text-[#f3f4f6] truncate">
                      {file.name}
                    </span>
                    <span className="text-[10px] text-[#667085] dark:text-[#94a3b8] shrink-0 font-mono">
                      ({(file.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="text-[#667085] hover:text-[#dc2626] p-0.5 rounded transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer buttons */}
        <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#e2e2dc] dark:border-[#283244]">
          <Button
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            isLoading={isLoading}
            disabled={files.length === 0}
          >
            <span>Process & Import</span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};
