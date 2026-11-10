"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Shield, AlertCircle, User, Lock, ArrowRight } from "lucide-react";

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
            setError("Please enter both username and password");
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
                "Invalid username or password. Please try again.";
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-dvh w-full flex items-center justify-center p-4 bg-gradient-to-tr from-slate-100 via-white to-blue-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-blue-950/20">
            {/* Card */}
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-xl shadow-blue-500/5 dark:shadow-black/50 p-6 sm:p-10">
                {/* Brand */}
                <div className="text-center mb-8">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-blue-700 flex items-center justify-center text-white shadow-md shadow-blue-500/25 mx-auto mb-4 text-2xl">
                        <Shield className="w-7 h-7" />
                    </div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                        Welcome back
                    </h1>
                </div>

                {/* Error Alert */}
                {error && (
                    <div className="mb-6 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-400 text-xs sm:text-sm flex items-center gap-3">
                        <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                        <span className="font-medium">{error}</span>
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. john"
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
                            size="lg"
                            type="submit"
                            isLoading={loading}
                            className="w-full shadow-md shadow-blue-500/20"
                        >
                            <span>Sign In</span>
                            <ArrowRight className="w-4 h-4" />
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
