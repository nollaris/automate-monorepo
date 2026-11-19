import { z } from "zod";

export const syncJobSchema = z.object({
  scope: z.string().min(1, "Hospital scope is required."),
  username: z.string().trim().min(1, "Portal username is required."),
  password: z.string().min(1, "Portal password is required."),
});

export type SyncJobFormValues = z.infer<typeof syncJobSchema>;
