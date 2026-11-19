"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/auth-context";
import { Input } from "@repo/ui/components/input";
import { Button } from "@repo/ui/components/button";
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
      router.replace("/");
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
    <div className="w-full max-w-sm bg-card rounded-md border border-border p-6 sm:p-7 shadow-xs">
      {/* Brand Header */}
      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center font-bold shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-foreground tracking-tight block">
              AccessOps
            </span>
            <span className="text-[11px] text-muted-foreground block -mt-0.5">
              Provisioning Desk
            </span>
          </div>
        </div>
        <h1 className="text-base font-semibold text-foreground tracking-tight">
          Sign in
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Directory & Mailbox provisioning management
        </p>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="mb-4 p-3 rounded-md bg-destructive-surface border border-destructive/30 text-destructive text-xs flex items-center gap-2.5">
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
      <div className="mt-6 pt-4 border-t border-border text-center">
        <p className="text-[11px] text-muted-foreground">
          Authorized IT administration personnel only
        </p>
      </div>
    </div>
  );
}
