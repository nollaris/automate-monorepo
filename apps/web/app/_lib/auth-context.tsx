"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import type { User } from "@/types";
import { authService } from "@/lib/api";

interface AuthContextType {
  user: User | null;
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
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Initialize cached user profile and clean up any legacy localStorage tokens
  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("refreshToken");
      const savedUser = localStorage.getItem("user");
      if (savedUser) {
        try {
          setUser(JSON.parse(savedUser));
        } catch {
          localStorage.removeItem("user");
        }
      }
    }
  }, []);

  const refreshUser = async () => {
    try {
      // authFetch uses HttpOnly cookies and automatically refreshes on 401
      const res = await authService.me();
      if (res.user) {
        setUser(res.user);
        if (typeof window !== "undefined") {
          localStorage.setItem("user", JSON.stringify(res.user));
        }
        return;
      }
    } catch {
      if (typeof window !== "undefined") {
        localStorage.removeItem("user");
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/login")) {
          window.location.href = "/login";
        }
      }
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    // Listen to session expiry events triggered by failed refresh in authFetch
    const handleAuthExpired = () => {
      setUser(null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("user");
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/login")) {
          window.location.href = "/login";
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
    if (!user) return;

    const interval = setInterval(
      async () => {
        try {
          const res = await authService.refreshToken();
          setUser(res.user);
        } catch {
          // If background silent refresh fails, reactive 401 interceptor in authFetch will handle subsequent calls
        }
      },
      4 * 60 * 1000,
    );

    return () => clearInterval(interval);
  }, [user]);

  const login = async (username: string, password: string) => {
    const res = await authService.login(username, password);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, logout, refreshUser }}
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
