"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import type { User } from "@/types/domain";
import { authService } from "@/lib/api/auth";
import {
  AUTH_CHANNEL_NAME,
  broadcastAuthEvent,
  clearLegacyLocalAuth,
  type AuthBroadcastMessage,
} from "@/lib/api/client";
import { clearAllListReturnUrls } from "@/lib/list-return-url";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{
  children: React.ReactNode;
  initialUser?: User | null;
}> = ({ children, initialUser }) => {
  const hasInitialUser = initialUser !== undefined;
  const [user, setUser] = useState<User | null>(initialUser ?? null);
  const [isLoading, setIsLoading] = useState<boolean>(!hasInitialUser);
  const userId = user?.id ?? null;

  // Clean up any legacy localStorage auth keys on mount
  useEffect(() => {
    clearLegacyLocalAuth();
  }, []);

  const refreshUser = async () => {
    try {
      // authFetch uses HttpOnly cookies and automatically refreshes on 401
      const res = await authService.me();
      if (res.user) {
        setUser(res.user);
        return;
      }
    } catch {
      if (typeof window !== "undefined") {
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
    if (!hasInitialUser) {
      refreshUser();
    }

    const handleAuthExpired = () => {
      clearAllListReturnUrls();
      setUser(null);
      if (typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        if (!currentPath.startsWith("/login")) {
          window.location.href = "/login";
        }
      }
    };

    window.addEventListener("auth:expired", handleAuthExpired);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event: MessageEvent<AuthBroadcastMessage>) => {
          const msg = event.data;
          if (!msg || typeof msg !== "object") return;
          if (msg.type === "refreshed" && msg.user) {
            setUser(msg.user);
          } else if (msg.type === "expired" || msg.type === "logout") {
            handleAuthExpired();
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener("auth:expired", handleAuthExpired);
      channel?.close();
    };
  }, [hasInitialUser]);

  // Proactive token refresh timer (every 4 minutes, since access token expires in 5 minutes).
  // Depend on `userId` so refreshing the user object does not reset the interval.
  useEffect(() => {
    if (userId === null) return;

    const interval = setInterval(
      async () => {
        try {
          const res = await authService.refreshToken();
          setUser(res.user);
        } catch {
          // If background silent refresh fails transiently, reactive 401 interceptor in authFetch handles subsequent calls
        }
      },
      4 * 60 * 1000,
    );

    return () => clearInterval(interval);
  }, [userId]);

  const login = async (username: string, password: string) => {
    const res = await authService.login(username, password);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      clearAllListReturnUrls();
      setUser(null);
      broadcastAuthEvent({ type: "logout", at: Date.now() });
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
