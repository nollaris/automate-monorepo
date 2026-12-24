import { cache } from "react";
import type { User } from "@/types/domain";
import { serverApiFetch } from "./server-client";

export const getServerCurrentUser = cache(async (): Promise<User | null> => {
  const result = await serverApiFetch<User>("/api/v1/auth/me");
  if (!result.data || result.error) {
    return null;
  }
  return result.data;
});
