import type { User } from "@/types";
import {
  API_BASE,
  apiClient,
  clearLegacyLocalAuth,
  extractErrorMessage,
  requestRefreshToken,
} from "./client";

export const authService = {
  async login(username: string, password: string) {
    const { data, error } = await apiClient.POST("/api/v1/auth/login", {
      body: { username, password },
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "Failed to sign in"));
    }

    const user = (data.data?.user ?? null) as unknown as User;
    clearLegacyLocalAuth();
    if (user && typeof window !== "undefined") {
      localStorage.setItem("user", JSON.stringify(user));
    }
    return { user, ...data };
  },

  async refreshToken(): Promise<{ user: User }> {
    const user = await requestRefreshToken();
    if (!user) {
      throw new Error("Failed to refresh session");
    }
    return { user };
  },

  async me(): Promise<{ user: User }> {
    const { data, error } = await apiClient.GET("/api/v1/auth/me");
    if (error || !data?.data) {
      throw new Error(extractErrorMessage(error, "Not authenticated"));
    }
    return { user: data.data as unknown as User };
  },

  async logout() {
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
    } catch {
      // ignore
    }
    clearLegacyLocalAuth();
  },

  async changePassword(new_password: string, confirm_password: string) {
    const { data, error } = await apiClient.POST(
      "/api/v1/auth/change-password",
      {
        body: { new_password, confirm_password },
      },
    );
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "Failed to change password"),
      );
    }
    return {
      message: data.data?.message || "Password changed successfully",
      ...data,
    };
  },
};
