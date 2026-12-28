import type { User } from "@/types/domain";
import {
  API_BASE,
  ApiHttpError,
  apiClient,
  clearLegacyLocalAuth,
  extractErrorMessage,
  requestRefreshToken,
} from "./client";

export const authService = {
  async login(username: string, password: string) {
    const { data, error, response } = await apiClient.POST(
      "/api/v1/auth/login",
      {
        body: { username, password },
      },
    );
    if (error || !data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "เข้าสู่ระบบไม่สำเร็จ"),
        response.status,
      );
    }

    const user = (data.data?.user ?? null) as unknown as User;
    clearLegacyLocalAuth();
    return { user, ...data };
  },

  async refreshToken(): Promise<{ user: User }> {
    const user = await requestRefreshToken();
    if (!user) {
      throw new Error("ต่ออายุเซสชันไม่สำเร็จ กรุณาเข้าสู่ระบบใหม่");
    }
    return { user };
  },

  async me(): Promise<{ user: User }> {
    const { data, error, response } = await apiClient.GET("/api/v1/auth/me");
    if (error || !data?.data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "กรุณาเข้าสู่ระบบ"),
        response.status,
      );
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
    const { data, error, response } = await apiClient.POST(
      "/api/v1/auth/change-password",
      {
        body: { new_password, confirm_password },
      },
    );
    if (error || !data) {
      throw new ApiHttpError(
        extractErrorMessage(error, "เปลี่ยนรหัสผ่านไม่สำเร็จ"),
        response.status,
      );
    }
    return {
      message: data.data?.message || "เปลี่ยนรหัสผ่านสำเร็จ",
      ...data,
    };
  },
};
