import createClient, { type ClientOptions } from "openapi-fetch";
import type { paths } from "./schema";

export type { paths } from "./schema";

export function createApiClient(options?: ClientOptions) {
  return createClient<paths>({
    baseUrl: options?.baseUrl ?? "/api",
    ...options,
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;

