import type { User } from "@/types/domain";
import { apiClient, extractErrorMessage } from "./client";

export const userService = {
  async listUsers(): Promise<{ users: User[] }> {
    const { data, error } = await apiClient.GET("/api/v1/users");
    if (error || !data) {
      throw new Error(
        extractErrorMessage(error, "โหลดรายชื่อผู้ใช้งานไม่สำเร็จ"),
      );
    }
    return { users: (data.data || []) as unknown as User[] };
  },

  async getUser(userId: number | string): Promise<User> {
    const { data, error } = await apiClient.GET("/api/v1/users/{user_id}", {
      params: { path: { user_id: Number(userId) } },
    });
    if (error || !data?.data) {
      throw new Error(extractErrorMessage(error, "โหลดข้อมูลผู้ใช้งานไม่สำเร็จ"));
    }
    return data.data as unknown as User;
  },

  async createUser(payload: {
    username: string;
    password: string;
    full_name?: string;
    role: string;
    must_change_password?: boolean;
    hospital_codes?: string[];
  }) {
    const { data, error } = await apiClient.POST("/api/v1/users", {
      body: {
        username: payload.username,
        password: payload.password,
        full_name: payload.full_name ?? null,
        role: payload.role,
        must_change_password: payload.must_change_password ?? true,
        hospital_codes: payload.hospital_codes ?? [],
      },
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "เพิ่มผู้ใช้งานไม่สำเร็จ"));
    }
    return data;
  },

  async updateUser(
    userId: number,
    payload: {
      full_name?: string;
      role: string;
      is_active: boolean;
      hospital_codes?: string[];
    },
  ) {
    const { data, error } = await apiClient.PUT("/api/v1/users/{user_id}", {
      params: { path: { user_id: userId } },
      body: {
        full_name: payload.full_name ?? null,
        role: payload.role,
        is_active: payload.is_active,
        hospital_codes: payload.hospital_codes ?? null,
      },
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "แก้ไขผู้ใช้งานไม่สำเร็จ"));
    }
    return data;
  },

  async resetPassword(
    userId: number,
    payload: { new_password: string; must_change_password?: boolean },
  ) {
    const { data, error } = await apiClient.POST(
      "/api/v1/users/{user_id}/reset-password",
      {
        params: { path: { user_id: userId } },
        body: {
          new_password: payload.new_password,
          must_change_password: payload.must_change_password ?? true,
        },
      },
    );
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "รีเซ็ตรหัสผ่านไม่สำเร็จ"));
    }
    return data;
  },

  async deleteUser(userId: number) {
    const { data, error } = await apiClient.DELETE("/api/v1/users/{user_id}", {
      params: { path: { user_id: userId } },
    });
    if (error || !data) {
      throw new Error(extractErrorMessage(error, "ลบผู้ใช้งานไม่สำเร็จ"));
    }
    return data;
  },
};
