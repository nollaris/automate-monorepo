import type { RequestFilterOptionsResponse } from "@/lib/api/requests";
import { serverApiFetch } from "@/lib/api/server-client";
import type { User } from "@/types/domain";

export async function getServerUsers(): Promise<{
  users: User[] | null;
  error: string | null;
}> {
  const result = await serverApiFetch<User[]>("/api/v1/users");
  return {
    users: result.data,
    error: result.error,
  };
}

export async function getServerUser(id: string) {
  const numericId = Number(id);
  if (!id || !Number.isInteger(numericId) || numericId <= 0) {
    return {
      data: null,
      error: "Invalid user identifier.",
      status: 400,
    };
  }
  return serverApiFetch<User>(`/api/v1/users/${numericId}`);
}

export async function getServerRequestFilters() {
  return serverApiFetch<RequestFilterOptionsResponse>(
    "/api/v1/requests/filters",
  );
}
