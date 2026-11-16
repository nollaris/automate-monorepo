"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Server, AlertCircle, User, Lock, ArrowRight } from "lucide-react";

export function LoginForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    try {
      setLoading(true);
      await login(username.trim(), password);
      const fromParam =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("from")
          : null;
      const targetUrl =
        fromParam && fromParam.startsWith("/") && !fromParam.startsWith("//")
          ? fromParam
          : "/";
      router.replace(targetUrl);
    } catch (err: any) {
      const msg =
        err?.message ||
        err?.response?.data?.detail ||
        "Invalid credentials. Please verify your username and password.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-sm bg-white dark:bg-[#181e28] rounded-md border border-[#e2e2dc] dark:border-[#283244] p-6 sm:p-7 shadow-xs">
      {/* Brand Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-md bg-[#2f5bea] text-white flex items-center justify-center font-bold shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight block">
              AccessOps
            </span>
            <span className="text-[11px] text-[#667085] dark:text-[#94a3b8] block -mt-0.5">
              Provisioning Desk
            </span>
          </div>
        </div>
        <h1 className="text-base font-semibold text-[#1d2330] dark:text-[#f3f4f6] tracking-tight">
          Sign in
        </h1>
        <p className="text-xs text-[#667085] dark:text-[#94a3b8] mt-0.5">
          Directory & Mailbox provisioning management
        </p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-3 rounded-md bg-[#fef2f2] dark:bg-[#2e1313] border border-[#dc2626]/30 text-[#dc2626] dark:text-[#f87171] text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="font-medium leading-snug">{error}</span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Input
          label="Username"
          type="text"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="e.g. operator"
          icon={<User className="w-3.5 h-3.5" />}
          autoFocus
          required
        />

        <Input
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          icon={<Lock className="w-3.5 h-3.5" />}
          required
        />

        <div className="pt-2">
          <Button
            variant="primary"
            size="md"
            type="submit"
            isLoading={loading}
            className="w-full"
          >
            <span>Sign in</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </form>

      {/* System footer hint */}
      <div className="mt-6 pt-4 border-t border-[#e2e2dc] dark:border-[#283244] text-center">
        <p className="text-[11px] text-[#667085] dark:text-[#94a3b8]">
          Authorized IT administration personnel only
        </p>
      </div>
    </div>
  );
}
