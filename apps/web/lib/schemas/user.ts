import { z } from "zod";
import { validatePasswordPolicy } from "@/lib/password";

export const userRoleSchema = z.enum(["admin", "operator", "audit"]);

export const createUserSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(2, "Username must be at least 2 characters."),
    password: z.string().min(1, "Initial password is required."),
    full_name: z.string().trim().optional().default(""),
    role: userRoleSchema,
    must_change_password: z.boolean().default(true),
    hospital_codes: z.array(z.string()).optional().default([]),
  })
  .superRefine((data, ctx) => {
    const policy = validatePasswordPolicy(data.password, 8);
    if (!policy.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message:
          policy.errors[0] || "Password must be at least 8 characters.",
      });
    }
  });

export type CreateUserFormValues = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  full_name: z.string().trim().optional().default(""),
  role: userRoleSchema,
  is_active: z.boolean().default(true),
  hospital_codes: z.array(z.string()).optional().default([]),
});

export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;

export const resetPasswordSchema = z
  .object({
    new_password: z.string().min(1, "New password is required."),
    must_change_password: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    const policy = validatePasswordPolicy(data.new_password, 8);
    if (!policy.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["new_password"],
        message:
          policy.errors[0] || "Password must be at least 8 characters.",
      });
    }
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
