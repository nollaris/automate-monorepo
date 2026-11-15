"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import type { User } from "@/types";
import { authService } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize from localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedUser = localStorage.getItem("user");
      const savedToken = localStorage.getItem("token");
      if (savedUser) {
        try {
          setUser(JSON.parse(savedUser));
        } catch {
          // ignore corrupted json
        }
      }
      if (savedToken) {
        setToken(savedToken);
      }
    }
  }, []);

  const refreshUser = async () => {
    const storedToken =
      typeof window !== "undefined" ? localStorage.getItem("token") : null;
    try {
      if (storedToken) {
        try {
          const res = await authService.me();
          if (res.user) {
            setUser(res.user);
            if (typeof window !== "undefined") {
              localStorage.setItem("user", JSON.stringify(res.user));
            }
            return;
          }
        } catch {
          // Token might have expired, try refresh below
        }
      }
      // Attempt silent refresh via HttpOnly refresh_token cookie
      const refreshRes = await authService.refreshToken();
      if (refreshRes.user) {
        setUser(refreshRes.user);
        setToken(refreshRes.token);
        if (typeof window !== "undefined") {
          localStorage.setItem("user", JSON.stringify(refreshRes.user));
          localStorage.setItem("token", refreshRes.token);
        }
      }
    } catch {
      if (typeof window !== "undefined") {
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/login")) {
          const fromParam =
            currentPath !== "/"
              ? `?from=${encodeURIComponent(currentPath)}`
              : "";
          window.location.href = `/login${fromParam}`;
        }
      }
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    // Listen to session expiry events triggered by failed refresh in authFetch
    const handleAuthExpired = () => {
      setUser(null);
      setToken(null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/login")) {
          const fromParam =
            currentPath !== "/"
              ? `?from=${encodeURIComponent(currentPath)}`
              : "";
          window.location.href = `/login${fromParam}`;
        }
      }
    };

    window.addEventListener("auth:expired", handleAuthExpired);
    return () => {
      window.removeEventListener("auth:expired", handleAuthExpired);
    };
  }, []);

  // Proactive token refresh timer (every 4 minutes, since access token expires in 5 minutes)
  useEffect(() => {
    if (!token) return;

    const interval = setInterval(
      async () => {
        try {
          const res = await authService.refreshToken();
          setToken(res.token);
          setUser(res.user);
        } catch {
          // If background silent refresh fails, reactive 401 interceptor in authFetch will handle subsequent calls
        }
      },
      4 * 60 * 1000,
    );

    return () => clearInterval(interval);
  }, [token]);

  const login = async (username: string, password: string) => {
    const res = await authService.login(username, password);
    setToken(res.token);
    setUser(res.user);
    if (typeof window !== "undefined") {
      localStorage.setItem("token", res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
    }
    return res.user;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setToken(null);
      setUser(null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("token");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, login, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
